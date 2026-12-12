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
from PIL import Image, ImageDraw

WEB = Path(__file__).parent / "web"
DISPLAY_VERSION = (WEB / "version.txt").read_text().strip()
SPRITES = Path(__file__).parent / "sprites"
SHARED = Path("/share/mochi")
ROOMS = {"winterstube", "schlafzimmer", "bad", "garage", "waschraum", "kueche"}
DAILY = {"kochen","ruehren","waesche","socken","baden","yuzu","polieren","sterne","strecken",
         "origami","tee","lesen","schnee","ruhen","huepfen","schlafen","mittagsschlaf","aufwachen"}
# When a live turn takes over, cross-fade from the nearest existing body pose.
FESTIVE = {
    "baumschmuck":"schnee", "einpacken":"origami", "zimtsterne":"kochen", "kakao":"ruhen",
    "lichterschiff":"baden", "schneeblasen":"yuzu", "sternenlicht":"sterne", "schneekugel":"sterne",
    "stiefel":"socken", "muetze":"ruhen", "beladen":"huepfen", "glocken":"polieren",
}
DAILY.update(FESTIVE)
PHASE = {"idle":"idle","listening":"listening","processing":"thinking","responding":"replying","done":"done"}
COUNTS = {"idle":1,"listening":12,"thinking":12,"replying":10,"done":8,"wake":5}
TILE_W, TILE_H = 226, 228


def jpeg(im):
    stream = io.BytesIO()
    im.convert("RGB").save(stream, "JPEG", quality=86)
    return stream.getvalue()


@lru_cache(maxsize=3)
def backdrop(room, shade, festive=False):
    image = Image.open(WEB / "assets/haus" / (room + ".webp")).convert("RGB")
    if festive:
        with Image.open(WEB / "assets/haus" / (room + "-fest.webp")) as decor:
            layer = decor.convert("RGBA")
            image.paste(layer, (0,0), layer)
    if room == "winterstube":
        for name, x, y, width in (("kissen",139,377,143),("buch",263,424,110),
                                  ("teetisch",806,423,110),("teeschale",806,389,43)):
            with Image.open(WEB / "assets/haus" / (name+".webp")) as prop:
                prop = prop.convert("RGBA").resize((width,round(width*prop.height/prop.width)),Image.Resampling.LANCZOS)
                image.paste(prop,(x-width//2,y-prop.height),prop)
    if shade:
        image = Image.blend(image, Image.new("RGB",image.size,(25,32,63)),shade*.055)
    return image, jpeg(image)


@lru_cache(maxsize=64)
def sprite(name):
    with Image.open(SPRITES / name) as im:
        return im.convert("RGBA")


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
        if phase in ("processing","responding","listening") and old in ("idle","done"):
            self.turn_scene = dict(self.scene) if time.time()-self.scene.get("at",0)<120 else {}
            self.turn_at = time.monotonic()
            self.woken = self.turn_at if self.turn_scene.get("id") in ("schlafen","mittagsschlaf") else 0
            self.resume = {**self.turn_scene, "turn":time.time_ns()//1000000}
        if phase != "responding":
            self.beats.clear()
            self.energy = 0
        self.notify()

    def cue(self, data):
        now = time.monotonic()
        self.last_packet = now
        phase = data.get("phase")
        if phase in PHASE:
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
        while self.beats and self.beats[0][0] <= time.monotonic():
            _, self.energy = self.beats.popleft()
        if self.realtime and time.monotonic()-self.last_packet>610:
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
                  "automatisch":scene.get("automatisch") is True, "shade":max(0,min(4,int(scene.get("shade",0)))),"at":now}
        except (ValueError,TypeError,KeyError,OverflowError):
            raise web.HTTPBadRequest() from None
        if self.display.phase=="idle":
            self.scene=data
            tmp=SHARED / "szene.tmp"
            tmp.write_text(json.dumps(data))
            tmp.replace(SHARED / "szene.json")
        return web.Response(status=204)

    def tile(self,phase,n):
        scene=self.turn_scene
        bg,_=backdrop(scene["room"],scene.get("shade",0),scene.get("fest",False))
        x,y=scene["x"],scene["y"]
        scale=(.67+max(0,min(1,(y-315)/147))*.32)/.94
        size=round(256*scale)
        left=max(0,min(960-TILE_W,x-TILE_W//2))
        top=max(0,min(480-TILE_H,y-TILE_H+14))
        tile=bg.crop((left,top,left+TILE_W,top+TILE_H))
        tx,ty=x-left,y-top
        draw=ImageDraw.Draw(tile,"RGBA")
        draw.ellipse((tx-57*scale,ty-4*scale,tx+57*scale,ty+6*scale),fill=(59,40,40,54))
        tag=PHASE[phase]
        if phase=="listening" and self.woken and time.monotonic()-self.woken<1.1:
            tag="wake"
            n=int((time.monotonic()-self.woken)*4.5)
        if tag=="idle":
            name="pose-ruhen.png"
        else:
            name=f"{tag}_{n%COUNTS[tag]:02d}.png"
        actor=sprite(name)
        elapsed=time.monotonic()-self.turn_at
        if 0<=elapsed<.32:
            prior=sprite("pose-"+FESTIVE.get(scene["id"],scene["id"])+".png")
            actor=Image.blend(prior,actor,elapsed/.32)
        h=size+(round(6*self.energy) if phase=="responding" else 0)
        actor=actor.resize((size,h),Image.Resampling.BILINEAR)
        tile.paste(actor,(tx-round(127*scale),ty-round(235*h/256)),actor)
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
