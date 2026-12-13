"""Companion web scene, local animation cues and small Dashcast tiles for one Echo."""
import asyncio
from collections import deque
from functools import lru_cache
import io
import json
import math
from pathlib import Path
import re
import socket
import time

from aiohttp import ClientError, ClientSession, ClientTimeout, web
from PIL import Image
import animation

WEB = Path(__file__).parent / "web"
DISPLAY_VERSION = (WEB / "version.txt").read_text().strip()
SPRITES = Path(__file__).parent / "sprites"
SHARED = Path("/share/mochi")
ROOMS = {"winterstube", "schlafzimmer", "bad", "garage", "waschraum", "kueche"}
DAILY = {"kochen","ruehren","waesche","socken","baden","yuzu","polieren","sterne","strecken",
         "origami","tee","lesen","schnee","ruhen","huepfen","schlafen","mittagsschlaf","aufwachen"}
DAILY.update({"baumschmuck","einpacken","zimtsterne","kakao","lichterschiff","schneeblasen",
              "sternenlicht","schneekugel","stiefel","muetze","beladen","glocken"})
TILE_W, TILE_H = 226, 256


def jpeg(im):
    stream = io.BytesIO()
    im.convert("RGB").save(stream, "JPEG", quality=86)
    return stream.getvalue()


FURNITURE = (("kissen",139,377,143,372),("buch",263,424,110,415),
             ("teetisch",806,423,110,414),("teeschale",806,389,43,414))


@lru_cache(maxsize=20)
def furniture(name, width, shade):
    with Image.open(WEB/"assets/haus"/(name+".webp")) as source:
        prop = source.convert("RGBA").resize((width,round(width*source.height/source.width)),
                                             Image.Resampling.LANCZOS)
    if shade:
        tint = Image.new("RGBA",prop.size,(25,32,63,0))
        tint.putalpha(prop.getchannel("A"))
        prop = Image.blend(prop,tint,shade*.055)
    return prop


@lru_cache(maxsize=3)
def backdrop(room, shade, festive=False):
    image = Image.open(WEB / "assets/haus" / (room + ".webp")).convert("RGB")
    if festive:
        with Image.open(WEB / "assets/haus" / (room + "-fest.webp")) as decor:
            layer = decor.convert("RGBA")
            image.paste(layer, (0,0), layer)
    if room == "winterstube":
        for name, x, y, width, _ in FURNITURE:
            prop = furniture(name,width,0)
            image.paste(prop,(x-width//2,y-prop.height),prop)
    if shade:
        image = Image.blend(image, Image.new("RGB",image.size,(25,32,63)),shade*.055)
    return image, jpeg(image)


@lru_cache(maxsize=1)
def fallback():
    with Image.open(Path(__file__).parent / "frames/room.jpg") as room:
        return room.convert("RGB").crop((300,24,660,384))


def prepare_room(room, shade, festive):
    backdrop(room, shade, festive)
    for name in ("koerper", "auge-links", "auge-rechts"):
        animation.layer(WEB / "assets/haus", name)


class House:
    def __init__(self, display):
        self.display = display
        self.scene = {}
        self.sky = {}
        self.resume = {}
        self.rev = 0
        self.changed = asyncio.Event()
        self.realtime = False
        self.beats = deque(maxlen=400)
        self.energy = 0
        self.envelope = 0
        self.beat_at = self.level_at = 0
        self.previous = None
        self.prepared = None
        self.preparing = asyncio.Lock()
        self.turn_scene = {}
        self.woken = 0
        self.turn_at = 0
        self.last_packet = 0
        self.finished_turn = 0
        self.return_requested = asyncio.Event()

    def notify(self):
        self.rev += 1
        self.changed.set()
        self.changed = asyncio.Event()

    def before_phase(self, phase):
        old = self.display.phase
        now = time.monotonic()
        self.previous = self.pose(old, now)
        if phase in ("processing","responding","listening") and old in ("idle","done"):
            # Match the voice relay when a sleeping browser stops sending
            # updates. Only a scheduled nap has a known end time.
            wall = time.time()
            age = wall - self.scene.get("at", 0)
            napping = (self.scene.get("id") == "mittagsschlaf" and
                       0 <= age < 3605 and self.scene.get("schlafBis", 0) > wall * 1000)
            self.turn_scene = dict(self.scene) if 0 <= age < 120 or napping else {}
            self.turn_at = now
            self.previous = animation.takeover(self.turn_scene, wall)
            self.woken = self.turn_at if self.turn_scene.get("id") in ("schlafen","mittagsschlaf") else 0
            self.resume = {**self.turn_scene, "turn":time.time_ns()//1000000}
        if phase != "responding":
            self.beats.clear()
            self.energy = self.envelope = 0
            self.beat_at = 0
        self.level_at = now
        self.notify()

    def cue(self, data):
        now = time.monotonic()
        self.last_packet = now
        phase = data.get("phase")
        if phase in animation.ACTIONS:
            if phase == "idle" and self.realtime and self.turn_scene:
                self.finished_turn = self.resume["turn"]
                self.return_requested.set()
            self.realtime = phase != "idle"
            self.display.select("done" if phase=="idle" and self.display.phase!="idle" else phase)
        elif self.realtime and self.display.phase == "responding" and isinstance(data.get("beat"),(float,int)):
            at = data.get("at",now)
            if now-2 <= at <= now+65:
                self.beats.append((at,max(0,min(data["beat"],1))))

    def clock(self):
        now = time.monotonic()
        while self.beats and self.beats[0][0] <= now:
            self.beat_at, self.energy = self.beats.popleft()
        # Smooth attacks and releases in real time, independently of client count.
        target = self.energy if now-self.beat_at < .17 else 0
        tau = .035 if target > self.envelope else .11
        self.envelope += (target-self.envelope)*(1-math.exp(-max(0,now-self.level_at)/tau))
        self.level_at = now
        if self.realtime and now-self.last_packet>610:
            self.realtime=False
            self.display.select("idle")

    async def return_browser(self, hook):
        if not hook:
            return
        if not re.fullmatch(r"[a-zA-Z0-9_-]{24,128}", hook):
            print("Die Kennung für die Gesprächsrückkehr ist ungültig.", flush=True)
            return
        endpoint = "http://homeassistant:8123/api/webhook/" + hook
        async with ClientSession(timeout=ClientTimeout(total=4)) as session:
            while True:
                await self.return_requested.wait()
                self.return_requested.clear()
                turn = self.finished_turn
                for attempt in range(3):
                    if self.realtime or self.finished_turn != turn:
                        break
                    try:
                        async with session.post(endpoint, json={"turn": turn}, allow_redirects=False) as response:
                            if response.status // 100 == 2:
                                break
                    except (ClientError, TimeoutError):
                        pass
                    if attempt < 2:
                        await asyncio.sleep(1 + attempt)
                else:
                    print("Home Assistant hat die Gesprächsrückkehr nicht bestätigt.", flush=True)

    async def watch_voice(self):
        SHARED.mkdir(exist_ok=True, parents=True)
        path = SHARED / "stimme.sock"
        path.unlink(missing_ok=True)
        sock = socket.socket(socket.AF_UNIX,socket.SOCK_DGRAM)
        sock.bind(str(path))
        sock.setblocking(False)
        try:
            while True:
                data = await asyncio.get_running_loop().sock_recv(sock,2048)
                try:
                    value=json.loads(data)
                    if isinstance(value,dict):
                        self.cue(value)
                except (TypeError,ValueError):
                    continue
        finally:
            sock.close()
            path.unlink(missing_ok=True)

    def weather(self, message):
        elevation=message.get("elevation")
        self.sky = {"weather":str(message.get("weather",""))[:32], "at":time.time_ns()//1000000,
                    "rising":message.get("rising") is True}
        if isinstance(elevation,(int,float)) and math.isfinite(elevation):
            self.sky["elevation"] = max(-90,min(90,elevation))
        azimuth=message.get("azimuth")
        if isinstance(azimuth,(int,float)) and math.isfinite(azimuth):
            self.sky["azimuth"] = azimuth % 360
        self.notify()

    def public(self):
        self.clock()
        return {"rev":self.rev,"phase":self.display.phase,"sky":self.sky,"resume":self.resume,
                "display_version": DISPLAY_VERSION}

    async def events(self, request):
        if request.query.get("since") == str(self.rev):
            try:
                await asyncio.wait_for(self.changed.wait(),25)
            except TimeoutError:
                pass
        return web.json_response(self.public(), headers={"Cache-Control":"no-store"})

    async def prepare(self):
        # A room report arrives ahead of the next conversation. Decode once,
        # outside the event loop, and coalesce bursts of room selections.
        async with self.preparing:
            if not self.scene or self.display.phase != "idle":
                return
            key = (self.scene["room"], self.scene.get("shade",0), self.scene.get("fest",False))
            if key != self.prepared:
                try:
                    await asyncio.to_thread(prepare_room, *key)
                except OSError:
                    return
                self.prepared = key

    async def snapshot(self, request):
        # Only the display page on this origin can publish a scene using browser credentials.
        if request.headers.get("Origin") != f"{request.scheme}://{request.host}" or request.content_type!="application/json":
            raise web.HTTPForbidden()
        try:
            scene = await request.json()
            if scene["room"] not in ROOMS or scene["id"] not in DAILY:
                raise ValueError()
            now=time.time()
            data={"room":scene["room"],"id":scene["id"],"fest":scene.get("fest") is True,"x":max(90,min(867,int(scene["x"]))),
                  "rundeBis":max(0,min((now+1800)*1000,float(scene.get("rundeBis",0)))),
                  "basisX":max(90,min(867,int(scene.get("basisX",scene["x"])))),
                  "basisY":max(255,min(458,int(scene.get("basisY",scene["y"])))),
                  "sekunden":max(0,min(16,float(scene.get("sekunden",0)))),
                  "y":max(255,min(458,int(scene["y"]))),"schlafBis":max(0,min((now+3605)*1000,float(scene.get("schlafBis",0)))),
                  "pausiert":scene.get("pausiert") is True,"unterwegs":scene.get("unterwegs") is True,
                  "automatisch":scene.get("automatisch") is True, "shade":max(0,min(4,int(scene.get("shade",0)))),"at":now}
        except (ValueError,TypeError,KeyError,OverflowError):
            raise web.HTTPBadRequest() from None
        if self.display.phase=="idle":
            self.scene=data
            tmp=SHARED / "szene.tmp"
            tmp.write_text(json.dumps(data))
            tmp.replace(SHARED / "szene.json")
            await self.prepare()
        return web.Response(status=204)

    def pose(self, phase, now):
        elapsed = max(0, now-self.display.since)
        waking = bool(self.woken and self.display.since-self.woken < .05)
        return animation.phase_pose(phase, elapsed, self.previous, waking, self.envelope)

    def tile(self, phase, n):
        scene = self.turn_scene
        if scene:
            bg,_ = backdrop(scene["room"],scene.get("shade",0),scene.get("fest",False))
            x,y = scene["x"],scene["y"]
            scale = animation.depth(y)
            left = max(0, min(960-TILE_W, x-TILE_W//2))
            top = max(0, min(480-TILE_H, y-TILE_H+14))
            tile = bg.crop((left,top,left+TILE_W,top+TILE_H))
        else:
            tile = fallback().copy()
            left,top,x,y,scale = 300,24,480,350,1.3
        now = time.monotonic()
        pose = self.pose(phase, now)
        water = scene.get("room") == "bad" and abs(x-649)<24 and y==312
        cushion = scene.get("room") == "winterstube" and scene["id"]=="schlafen"
        animation.render(tile,WEB/"assets/haus",x-left,y-top,scale,pose,phase,
                         max(0,now-self.display.since),self.envelope,water,cushion)
        # Match the browser's depth order. At the reading spot the open book
        # and at the tea spot the cup should remain in front during the turn.
        if scene.get("room") == "winterstube":
            for name, px, py, width, ground in FURNITURE:
                if y>ground or (name=="kissen" and y==ground) or abs(px-x)>width/2+120:
                    continue
                prop = furniture(name,width,scene.get("shade",0))
                tile.paste(prop,(px-left-width//2,py-top-prop.height),prop)
        return left,top,jpeg(tile)

    def app(self):
        app=web.Application(client_max_size=4096)
        async def index(request):
            return web.FileResponse(WEB/"index.html",headers={"Cache-Control":"no-cache"})
        app.router.add_get("/haus/ereignisse",self.events)
        app.router.add_post("/haus/szene",self.snapshot)
        app.router.add_get("/",index)
        app.router.add_get("/index.html",index)
        app.router.add_static("/",WEB,show_index=False)
        return app
