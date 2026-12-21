"""Measure the JPEG payload of a synthetic conversation without a device or account."""
import io
import math
from pathlib import Path
import sys
import time
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "live/mochi_turn_display"))
import house
import server

ROOMS = [
    ("winterstube", 405, 428), ("bad", 649, 312), ("schlafzimmer", 474, 312),
    ("garage", 162, 369), ("kueche", 715, 366), ("simulator", 425, 411),
    ("waschraum", 212, 375),
]


def frames():
    display = server.Display("synthetic")
    view = display.house
    with patch.object(house, "time", wraps=time) as clock:
        for room, x, y in ROOMS:
            view.turn_scene = dict(room=room, id="ruhen", x=x, y=y, shade=3, fest=True)
            for phase in ("listening", "processing", "responding"):
                display.phase, display.since = phase, 1234.
                rate = server.RATE[phase]
                previous = None
                for n in range(3 * rate):
                    view.envelope = .5 + .4 * math.sin(n * .4)
                    clock.monotonic.return_value = display.since + n / rate
                    frame = view.render_tile(phase, n)
                    packet = house.picture(frame, previous if n % (2 * rate) else None)
                    yield room, phase, n, frame, packet
                    previous = frame


def main():
    before = after = pixels = changed = count = 0
    for _, _, _, (x, y, tile), packet in frames():
        count += 1
        pixels += tile.width * tile.height
        before += len(house.jpeg(tile))
        if packet:
            left, top, data = packet
            with Image.open(io.BytesIO(data)) as piece:
                assert x <= left <= x + tile.width - piece.width
                assert y <= top <= y + tile.height - piece.height
                changed += piece.width * piece.height
            after += len(data)
    print(f"{count} frames, excluding room backdrops and protocol headers")
    print(f"Pixels: {pixels:,} to {changed:,} ({1-changed/pixels:.1%} fewer)")
    print(f"JPEG bytes: {before:,} to {after:,} ({1-after/before:.1%} fewer)")


if __name__ == "__main__":
    main()
