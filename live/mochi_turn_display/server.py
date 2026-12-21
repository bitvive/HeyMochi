"""TECHO5 Dashcast display for one Show 5. The only input from Assist is its phase."""
import asyncio
import hashlib
import json
import struct
import sys
import time
from pathlib import Path

from noise.connection import NoiseConnection
from cryptography.exceptions import InvalidTag
from noise.exceptions import NoiseHandshakeError, NoiseInvalidMessage
from aiohttp import web
from house import House, backdrop, picture
from animation import RATE, DONE_SECONDS

ROOT = Path(__file__).parent / "frames"
SIZE = (960, 480)
PHASES = {phase: sorted(ROOT.glob(phase + "_*.jpg"))
          for phase in RATE}
ROOM = (ROOT / "room.jpg").read_bytes()


class Display:
    def __init__(self, key):
        self.psk = hashlib.sha256(("techo5-dashcast psk:" + key).encode()).digest()
        self.phase = "idle"
        self.changed = asyncio.Event()
        self.since = time.monotonic()
        self.clients = 0
        self.last_frame = None
        self.house = House(self)
        self.done_timer = None

    def select(self, phase):
        if phase != self.phase:
            if self.done_timer:
                self.done_timer.cancel()
                self.done_timer = None
            self.house.before_phase(phase)
            self.phase = phase
            self.since = time.monotonic()
            self.changed.set()
            self.changed = asyncio.Event()
            if phase == "done":
                self.done_timer = asyncio.get_running_loop().call_later(
                    DONE_SECONDS, self.select, "idle")

    async def commands(self):
        reader = asyncio.StreamReader(limit=4096)
        await asyncio.get_running_loop().connect_read_pipe(
            lambda: asyncio.StreamReaderProtocol(reader), sys.stdin.buffer)
        while line := await reader.readline():
            try:
                message = json.loads(line)
                phase = message.get("phase")
            except (ValueError, AttributeError):
                continue
            if message.get("kind") == "himmel":
                self.house.weather(message)
            if not self.house.realtime and phase in ("idle", "listening", "processing", "responding"):
                self.select("done" if phase == "idle" and self.phase == "responding" else phase)

    async def serve(self, reader, writer):
        if self.clients >= 6:
            writer.close()
            return
        self.clients += 1
        try:
            noise = NoiseConnection.from_name(b"Noise_NNpsk0_25519_ChaChaPoly_SHA256")
            noise.set_as_responder()
            noise.set_psks(self.psk)
            noise.set_prologue(b"techo5-dashcast/1")
            noise.start_handshake()
            async with asyncio.timeout(6):
                noise.read_message(await record(reader, 256))
                wire(writer, noise.write_message())
                await writer.drain()
                hello = bytearray()
                while b"\n" not in hello and len(hello) < 4096:
                    hello.extend(noise.decrypt(await record(reader, 4112)))
                if len(hello) > 4096 or b"\n" not in hello:
                    return
                request = json.loads(hello.split(b"\n", 1)[0])
            if not isinstance(request, dict):
                return

            async def send(kind, data):
                packet = struct.pack(">IB", len(data) + 1, kind) + data
                for start in range(0, len(packet), 60000):
                    wire(writer, noise.encrypt(packet[start:start+60000]))
                async with asyncio.timeout(4):
                    await writer.drain()

            if request.get("list"):
                await send(4, b'["Mochi"]')
                return
            if (request.get("w"), request.get("h")) != SIZE:
                await send(2, b"Display requires 960 x 480")
                return
            last = previous = None
            last_scene = None
            while not reader.at_eof():
                self.house.clock()
                # Capture the event before any socket await: a phase change
                # during a slow write must wake the next iteration immediately.
                changed, phase, since = self.changed, self.phase, self.since
                scene = self.house.turn_scene
                scene_key = (scene.get("room"), scene.get("shade", 0), scene.get("fest", False), self.house.turn_at)
                if last_scene != scene_key:
                    background = backdrop(*scene_key[:3])[1] if scene else ROOM
                    await send(1, bytes(4) + background)
                    last_scene = scene_key
                    last = previous = None
                if changed.is_set():
                    continue
                elapsed = time.monotonic()-since
                n = int(elapsed*RATE[phase])
                position = (since,phase,n)
                if position != last:
                    # Render once, but compute damage against what this client
                    # actually received. A slow client may skip arbitrary frames.
                    key = (scene_key,position)
                    if self.last_frame is None or self.last_frame[0] != key:
                        self.last_frame = key, self.house.render_tile(phase, n)
                    frame = self.last_frame[1]
                    # Rebase on phase changes and every two seconds.
                    reset = last is None or last[:2] != position[:2] or last[2]//(2*RATE[phase]) != n//(2*RATE[phase])
                    patch = picture(frame, None if reset else previous)
                    if patch:
                        x, y, tile = patch
                        await send(1, struct.pack(">HH", x, y)+tile)
                    else:
                        await send(6, b"")
                    previous = frame
                    last = position
                else:
                    await send(6,b"")
                # Keep the original deadline. Missed frames are skipped, never
                # queued, so a busy renderer cannot delay the next answer.
                deadline = since + (n+1)/RATE[phase]
                interval = max(.001,deadline-time.monotonic())
                try:
                    await asyncio.wait_for(changed.wait(),interval)
                except TimeoutError:
                    pass
        except (InvalidTag, NoiseHandshakeError, NoiseInvalidMessage, OSError, TimeoutError, ValueError, asyncio.IncompleteReadError):
            pass
        finally:
            self.clients -= 1
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass


async def record(reader, limit):
    size, = struct.unpack(">I", await reader.readexactly(4))
    if not 0 < size <= limit:
        raise ValueError("Invalid record size")
    return await reader.readexactly(size)


def wire(writer, payload):
    writer.write(struct.pack(">I", len(payload)) + payload)


async def main():
    options = json.loads(Path("/data/options.json").read_text())
    key = options["display_key"]
    if len(key) < 24 or not all(PHASES.values()):
        raise SystemExit("Display key (24+ characters) and frames are required.")
    display = Display(key)
    server = await asyncio.start_server(display.serve, "0.0.0.0", 9555, limit=8192)
    runner = web.AppRunner(display.house.app(), access_log=None)
    await runner.setup()
    try:
        await web.TCPSite(runner,"0.0.0.0",9556).start()
        async with server:
            await asyncio.gather(display.commands(), display.house.watch_voice(),
                                 display.house.return_browser(options.get("return_webhook")), server.serve_forever())
    finally:
        await runner.cleanup()


if __name__ == "__main__":
    asyncio.run(main())
