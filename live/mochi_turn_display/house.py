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
from PIL import Image, ImageChops
import animation

WEB = Path(__file__).parent / "web"
SPRITES = Path(__file__).parent / "sprites"
SHARED = Path("/share/mochi")
ROOMS = {"winterstube", "schlafzimmer", "bad", "garage", "simulator", "waschraum", "kueche"}
DAILY = {"kochen","ruehren","waesche","socken","baden","yuzu","polieren","sterne","strecken",
         "origami","tee","lesen","schnee","ruhen","huepfen","schlafen","mittagsschlaf","aufwachen"}
DAILY.update({"luftballon", "schweben", "andrehen", "taumeln", "wenden",
              "tuerme", "giessen", "aufbluehen", "ente", "schaum",
              "fernrohr", "sternbild", "schaefchen", "wolke", "wolle",
              "schal", "sockenpuppe", "duett", "aufziehen", "rampe",
              "loeten", "entwickeln", "simrig"})
DAILY.update({"baumschmuck","einpacken","zimtsterne","kakao","lichterschiff","schneeblasen",
              "sternenlicht","schneekugel","stiefel","muetze","beladen","glocken"})
REQUESTS = {"huepfen","socken","simrig","origami","tee","kochen","ruehren","polieren",
            "wenden","giessen","schaefchen","sternbild","duett","ente","rampe",
            "schal","strecken","schnee","lesen","schaum"}
TILE_W, TILE_H = 304, 288


def jpeg(im):
    stream = io.BytesIO()
    rgb = im if im.mode == "RGB" else im.convert("RGB")
    rgb.save(stream, "JPEG", quality=86)
    return stream.getvalue()


def picture(frame, previous):
    """Send only changed JPEG blocks relative to this client's last successful frame."""
    x, y, image = frame
    if previous is not None and previous[:2] == (x, y) and previous[2].size == image.size:
        box = ImageChops.difference(image, previous[2]).getbbox()
        if box is None:
            return None
        # Keep the original 4:2:0 JPEG block grid. Cover both the old
        # silhouette and the new one, including antialiasing and shadows.
        left, top, right, bottom = box
        left, top = left//16*16, top//16*16
        right = min(image.width, (right+15)//16*16)
        bottom = min(image.height, (bottom+15)//16*16)
        image = image.crop((left, top, right, bottom))
        x, y = x+left, y+top
    return x, y, jpeg(image)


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
    animation.dough()
    for name in ("auge-links", "auge-rechts"):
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
        self.beats = deque(maxlen=2400)
        self.mood = None
        self.version = (WEB / "version.txt").read_text().strip()
        self.energy = 0
        self.envelope = self.trailing = 0
        self.beat_at = self.level_at = 0
        self.mirror = True
        self.focus = 0
        self.focus_at = self.focus_start = self.nod_at = float("-inf")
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
        if phase == "listening":
            self.mirror = not self.mirror
        self.focus = 0
        self.focus_at = self.focus_start = self.nod_at = float("-inf")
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
            self.energy = self.envelope = self.trailing = 0
            self.beat_at = 0
        self.level_at = now
        self.notify()

    def cue(self, data):
        now = time.monotonic()
        self.last_packet = now
        phase = data.get("phase")
        if phase in animation.ACTIONS:
            # HA checks that this turn closed the browser. Scene freshness
            # determines the pose only, never whether to notify HA.
            if phase == "idle" and self.realtime and self.resume.get("turn"):
                self.finished_turn = self.resume["turn"]
                self.return_requested.set()
            self.realtime = phase != "idle"
            self.display.select("done" if phase=="idle" and self.display.phase!="idle" else phase)
            mood = data.get("mood")
            self.mood = (mood if phase == "responding" and isinstance(mood, str)
                         and "reply_"+mood in animation.TABLE["poses"] else None)
        elif self.realtime and self.display.phase == "listening" and data.get("focus") is True:
            if now-self.focus_at > .38:
                self.focus_start = now
            self.focus_at = now
        elif self.realtime and "activity" in data and self.resume.get("turn"):
            if isinstance(data["activity"], str) and data["activity"] in REQUESTS:
                self.resume["activity"] = data["activity"]
            elif data["activity"] is None:
                self.resume.pop("activity", None)
            self.notify()
        elif self.realtime and self.display.phase == "responding" and isinstance(data.get("beat"),(float,int)):
            at = data.get("at",now)
            if now-2 <= at <= now+65:
                levels = data.get("levels")
                if isinstance(levels, list) and 0 < len(levels) <= 64 and all(
                        isinstance(v, (int, float)) and math.isfinite(v) for v in levels):
                    for i, v in enumerate(levels):
                        self.beats.append((at+.04*i,max(0,min(v,1))))
                else:
                    self.beats.append((at,max(0,min(data["beat"],1))))

    def clock(self):
        now = time.monotonic()
        while self.beats and self.beats[0][0] <= now:
            self.beat_at, self.energy = self.beats.popleft()
        # Smooth attacks and releases in real time, independently of client count.
        target = self.energy if now-self.beat_at < .17 else 0
        tau = .035 if target > self.envelope else .11
        dt = max(0,now-self.level_at)
        self.envelope += (target-self.envelope)*(1-math.exp(-dt/tau))
        self.trailing += (self.envelope-self.trailing)*(1-math.exp(-dt/.145))
        if self.display.phase == "listening":
            gap = now-self.focus_at
            engaged = gap < .235
            self.focus += (int(engaged)-self.focus)*(1-math.exp(-dt/(.091 if engaged else .19)))
            # Wait through small pauses. One acknowledgement per phrase,
            # with a refractory period, even when two clients are rendering.
            if (.235 <= gap < .4 and self.focus_at-self.focus_start >= .28
                    and self.nod_at < self.focus_start and now-self.nod_at > 1.55):
                self.nod_at = now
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
                "display_version":self.version,"mood":self.mood}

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
                  "sekunden":max(0,min(60,float(scene.get("sekunden",0)))),
                  "y":max(255,min(458,int(scene["y"]))),"schlafBis":max(0,min((now+3605)*1000,float(scene.get("schlafBis",0)))),
                  "pausiert":scene.get("pausiert") is True,"unterwegs":scene.get("unterwegs") is True,
                  "automatisch":scene.get("automatisch") is True, "shade":max(0,min(4,int(scene.get("shade",0)))),"at":now}
        except (ValueError,TypeError,KeyError,OverflowError):
            raise web.HTTPBadRequest() from None
        if self.display.phase=="idle":
            if scene.get("displayVersion") == self.version:
                data["displayVersion"] = self.version
                hz = scene.get("paintHz")
                if type(hz) in (float,int) and 0 < hz <= 65:
                    data["paintHz"] = round(hz,1)
            self.scene=data
            tmp=SHARED / "szene.tmp"
            tmp.write_text(json.dumps(data))
            tmp.replace(SHARED / "szene.json")
            await self.prepare()
        return web.Response(status=204)

    def pose(self, phase, now):
        elapsed = max(0, now-self.display.since)
        waking = bool(self.woken and self.display.since-self.woken < .05)
        nod = math.sin(math.pi*animation.ease((now-self.nod_at)/.37)) if 0 < now-self.nod_at < .37 else 0
        return animation.phase_pose(phase, elapsed, self.previous, waking, self.envelope, self.mood,
                                    self.trailing, mirror=self.mirror, focus=self.focus, nod=nod)

    def render_tile(self, phase, n):
        scene = self.turn_scene
        if scene:
            bg,_ = backdrop(scene["room"],scene.get("shade",0),scene.get("fest",False))
            x,y = scene["x"],scene["y"]
            scale = animation.depth(y)
            left = max(0, min(960-TILE_W, x-TILE_W//2))
            top = max(0, min(480-TILE_H, y-TILE_H+8))
            tile = bg.crop((left,top,left+TILE_W,top+TILE_H))
        else:
            tile = fallback().copy()
            left,top,x,y,scale = 300,24,480,350,1.3
        now = time.monotonic()
        pose = self.pose(phase, now)
        water = scene.get("room") == "bad" and abs(x-649)<24 and y==312
        cushion = scene.get("room") == "winterstube" and scene["id"]=="schlafen"
        animation.render(tile,WEB/"assets/haus",x-left,y-top,scale,pose,phase,
                         max(0,now-self.display.since),max(self.envelope,self.focus),water,cushion)
        # Match the browser's depth order. At the reading spot the open book
        # and at the tea spot the cup should remain in front during the turn.
        if scene.get("room") == "winterstube":
            for name, px, py, width, ground in FURNITURE:
                if y>ground or (name=="kissen" and y==ground) or abs(px-x)>width/2+120:
                    continue
                prop = furniture(name,width,scene.get("shade",0))
                tile.paste(prop,(px-left-width//2,py-top-prop.height),prop)
        return left, top, tile

    def tile(self, phase, n):
        return picture(self.render_tile(phase, n), None)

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
