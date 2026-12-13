"""Measure both local apps using repeatable poses and generated PCM, without I/O to devices."""
import argparse
from array import array
import hashlib
import json
import math
from pathlib import Path
import statistics
import sys
import time
from types import SimpleNamespace
from unittest.mock import patch

SCENES = [
    ("winterstube", "lesen", 252, 415),
    ("bad", "baden", 649, 312),
    ("kueche", "kochen", 347, 355),
    ("waschraum", "muetze", 392, 403),
    ("garage", "polieren", 420, 371),
    ("schlafzimmer", "mittagsschlaf", 474, 312),
]


def display():
    import animation
    import house
    digest = hashlib.sha256()
    timings = []
    screen = SimpleNamespace(phase="idle", since=1)
    view = house.House(screen)
    now = 1
    # Match the scene clock across runs. Only time the actual tile renderer.
    with patch.object(house, "time", SimpleNamespace(monotonic=lambda: now)):
        for i, (room, action, x, y) in enumerate(SCENES):
            view.turn_scene = dict(room=room, id=action, x=x, y=y, shade=i % 5, fest=bool(i % 2))
            house.prepare_room(room, i % 5, bool(i % 2))
            view.previous = animation.sample(action, .47)
            view.woken = now if action == "mittagsschlaf" else 0
            for phase, seconds in (("listening", 4), ("processing", 3), ("responding", 5), ("done", 1)):
                screen.phase = phase
                screen.since = now
                rate = animation.RATE[phase]
                for n in range(rate * seconds):
                    now = screen.since + n / rate
                    view.envelope = (n % 11) * .1 if phase == "responding" else 0
                    start = time.process_time_ns()
                    left, top, tile = view.tile(phase, n)
                    timings.append((time.process_time_ns() - start) / 1e6)
                    digest.update(f"{left},{top},".encode())
                    digest.update(tile)
                view.previous = view.pose(phase, now)
    timings.sort()
    return dict(frames=len(timings), sha256=digest.hexdigest(), cpu_ms=round(sum(timings), 3),
                median_ms=round(statistics.median(timings), 4), p95_ms=round(timings[int(.95*len(timings))], 4))


def generated_audio():
    samples = array("h", (int(7200 * math.sin(math.tau * (173 + i % 1000 / 160) * i / 24000)
                                * math.sin(i / 3000)**3) if i % 30000 > 5000 else 0
                          for i in range(25 * 24000)))
    if sys.byteorder != "little":
        samples.byteswap()
    return samples.tobytes()


def audio(packet):
    from listening import Evidence
    from speech_level import SpeechLevel
    detector, level = Evidence(), SpeechLevel()
    start = time.process_time_ns()
    for i in range(0, len(packet), 1920):
        detector.feed(packet[i:i+1920])
    mid = time.process_time_ns()
    outcome = detector.verdict()
    end = time.process_time_ns()
    result = b"".join(level.process(packet[i:i+4800]) for i in range(0, len(packet), 4800))
    final = time.process_time_ns()
    return dict(seconds=len(packet)//48000, verdict=outcome, sha256=hashlib.sha256(result).hexdigest(),
                input_ms=round((mid-start)/1e6, 3), verdict_ms=round((end-mid)/1e6, 3),
                output_ms=round((final-end)/1e6, 3))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apps", type=Path, nargs="?", default=Path(__file__).resolve().parents[1]/"live")
    parser.add_argument("--runs", type=int, default=5)
    args = parser.parse_args()
    for name in ("mochi_turn_display", "mochi_realtime"):
        path = args.apps.resolve()/name
        if not (path/"config.yaml").is_file():
            parser.error(f"Missing app: {name}")
        sys.path.insert(0, str(path))
    pcm = generated_audio()
    for run in range(1, args.runs+1):
        print(json.dumps(dict(run=run, display=display(),
                              audio=[audio(pcm[:n*48000]) for n in (1, 5, 25)])), flush=True)


if __name__ == "__main__":
    main()
