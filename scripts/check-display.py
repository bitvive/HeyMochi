"""Measure the local Dashcast stream with a simulated Show and synthetic speech."""
import argparse
import asyncio
from collections import defaultdict
import hashlib
import io
import json
from pathlib import Path
import statistics
import struct
import sys
import time

from noise.connection import NoiseConnection
from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("app", type=Path, nargs="?", default=Path(__file__).resolve().parents[1]/"live/mochi_turn_display")
parser.add_argument("--cycles", type=int, default=1)
parser.add_argument("--baseline", action="store_true")
parser.add_argument("--cold", action="store_true", help="Skip standby room preparation")
args = parser.parse_args()
sys.path.insert(0,str(args.app.resolve()))
import server
import house

ROOMS = [
    ("simulator", "simrig", 153, 277),
    ("simulator", "entwickeln", 421, 357),
    ("winterstube", "lesen", 252, 415),
    ("bad", "baden", 649, 312),
    ("kueche", "kochen", 347, 355),
    ("waschraum", "muetze", 392, 403),
    ("garage", "polieren", 420, 371),
    ("schlafzimmer", "mittagsschlaf", 474, 312),
]
KEY = "test-only-on-loopback-no-device"


def motion_checks():
    import animation as a
    assert house.DAILY.issubset(a.TABLE["poses"])
    for action in house.DAILY:
        before = a.sample(action, .47)
        for phase in ("listening","processing","responding","listening","done"):
            assert before == a.phase_pose(phase, 0, before, False, .7)
            before = a.phase_pose(phase, .092, before, False, .7)
    scene = dict(id="kochen", x=347,y=355, basisX=347, sekunden=0, at=10)
    a.takeover(scene, 17)
    assert scene["x"] == round(347+144*a.depth(355))
    scene["pausiert"] = True
    a.takeover(scene, 17)
    assert scene["x"] == 347
    assert a.phase_pose("listening", .02, a.sample("schlafen",1), True, 0).lids < .1
    assert a.phase_pose("listening", 1.34, None, True, 0).lids > .95


async def run():
    if not args.baseline:
        motion_checks()
    display = server.Display(KEY)
    h = display.house
    h.scene = dict(room="winterstube", id="lesen", x=252,y=415,at=time.time())
    warm = not (args.baseline or args.cold)
    if warm:
        await h.prepare()
    h.cue({"phase":"listening"})
    listener = await asyncio.start_server(display.serve, "127.0.0.1", 0)
    async with listener:
        reader, writer = await asyncio.open_connection("127.0.0.1", listener.sockets[0].getsockname()[1])
        noise = NoiseConnection.from_name(b"Noise_NNpsk0_25519_ChaChaPoly_SHA256")
        noise.set_as_initiator()
        noise.set_psks(hashlib.sha256(("techo5-dashcast psk:"+KEY).encode()).digest())
        noise.set_prologue(b"techo5-dashcast/1")
        noise.start_handshake()
        server.wire(writer,noise.write_message())
        await writer.drain()
        noise.read_message(await server.record(reader,256))
        server.wire(writer,noise.encrypt(b'{"w":960,"h":480}\n'))
        await writer.drain()
        times = defaultdict(list)
        packets = defaultdict(list)
        delays = []
        first = []
        backgrounds = 0

        async def receive():
            nonlocal backgrounds
            while True:
                data = bytearray(noise.decrypt(await server.record(reader,65535)))
                length, kind = struct.unpack(">IB",data[:5])
                while len(data)<length+4:
                    data.extend(noise.decrypt(await server.record(reader,65535)))
                assert len(data)==length+4
                if kind==6:
                    continue
                assert kind==1
                x,y = struct.unpack(">HH",data[5:9])
                image = Image.open(io.BytesIO(data[9:]))
                image.load()
                if image.size==(960,480):
                    assert (x,y)==(0,0)
                    backgrounds += 1
                    continue
                assert 0 < image.width <= house.TILE_W and 0 < image.height <= house.TILE_H
                assert image.width % 16 == image.height % 16 == 0
                assert x+image.width <=960 and y+image.height<=480
                key = (display.since,display.phase)
                now = time.monotonic()
                if not packets[key]:
                    delays.append((now-display.since)*1000)
                    if display.phase=="listening" and abs(display.since-h.turn_at)<.05:
                        first.append(delays[-1])
                packets[key].append((now,len(data),hash(bytes(data))))

        task = asyncio.create_task(receive())
        try:
            await asyncio.sleep(.31)
            for i in range(args.cycles):
                room,action,x,y = ROOMS[i%len(ROOMS)]
                h.scene = dict(room=room,id=action,x=x,y=y,basisX=x,basisY=y,at=time.time(),
                               shade=i%5,fest=bool(i%2),sekunden=2.2)
                if warm:
                    await h.prepare()
                for phase,duration in (("listening",1.56),("processing",1.12),("responding",2.4),
                                       ("listening",.86),("responding",1.63),("idle",1.06)):
                    mood = ("frech", "muffelig", "sanft", "sachlich", "staunen", "stolz", "warm")[i%7]
                    h.cue({"phase":phase, "mood":mood})
                    if not args.baseline:
                        assert h.mood == (mood if phase == "responding" else None)
                    key = (display.since,display.phase)
                    if phase=="responding":
                        for j in range(24):
                            h.cue({"beat":(j%5)/5,"at":display.since+j*.095})
                    await asyncio.sleep(duration)
                    if task.done():
                        task.result()
                    rows = packets[key]
                    assert rows, key
                    assert len({r[2] for r in rows})>=2, ("identical frames",key)
                    for left, right in zip(rows,rows[1:]):
                        times[key[1]].append(1000*(right[0]-left[0]))
                    if not args.baseline and phase=="listening" and duration<1:
                        assert not h.beats and h.envelope==0
                if not args.baseline:
                    assert display.phase == "idle"
                    key = (display.since, "idle")
                    await asyncio.sleep(2.1)
                    idle_frames = packets[key]
                    assert len(idle_frames) >= 7 and len({r[2] for r in idle_frames}) >= 2, "frozen idle"
                    print(json.dumps({"idle_frames": len(idle_frames), "distinct": len({r[2] for r in idle_frames})}))
                print(json.dumps({"cycle":i+1,"room":room,"frames":sum(map(len,packets.values()))}),flush=True)
            assert backgrounds>=args.cycles
            for phase,intervals in sorted(times.items()):
                fps=1000/statistics.mean(intervals)
                print(json.dumps({"phase":phase,"fps":round(fps,2),
                                  "p95_ms":round(sorted(intervals)[int(.95*len(intervals))],2),
                                  "max_ms":round(max(intervals),2)}))
                if not args.baseline:
                    assert fps>=server.RATE[phase]*.8,(phase,fps)
            print(json.dumps({"phase_first_median_ms":round(statistics.median(delays),2),
                              "phase_first_max_ms":round(max(delays),2),"backgrounds":backgrounds,
                              "room_first_median_ms":round(statistics.median(first),2),
                              "room_first_max_ms":round(max(first),2),"warm":warm}))
        finally:
            task.cancel()
            await asyncio.gather(task,return_exceptions=True)
            writer.close()
            await writer.wait_closed()
            if display.done_timer:
                display.done_timer.cancel()


if __name__=="__main__":
    asyncio.run(run())
