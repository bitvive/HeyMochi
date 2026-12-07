"""Run the release ARM executable with the TECHO5 Show 5 simulator on Linux."""
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import time


def main(simulator, release):
    phases = ("listening", "thinking", "replying", "done", "failed")
    release = Path(release).resolve()
    pack = json.loads((Path(__file__).resolve().parents[1] / "pack.json").read_text())
    if set(pack["phases"]) != set(phases):
        raise ValueError("Mochi needs its own animation for each conversation phase")
    with tempfile.TemporaryDirectory() as work:
        screen = Path(work) / "show5.png"
        log = Path(work) / "simulator.log"
        command = [simulator, "-manifest", release / "addon.json", "-size", "show5",
                   "-png", screen, "--", "qemu-arm", release / "techo5-turn-mochi-arm"]
        with log.open("wb") as output, subprocess.Popen(
            command, stdin=subprocess.PIPE, stdout=output, stderr=subprocess.STDOUT
        ) as device:
            try:
                deadline = time.monotonic() + 90
                while time.monotonic() < deadline and device.poll() is None:
                    if "drew the turn look's phases, as a show5 draws them" in log.read_text():
                        break
                    time.sleep(0.5)
                else:
                    details = [line[:300] for line in log.read_text().splitlines()
                               if "request turn.frame" not in line]
                    raise RuntimeError("\n".join(details[-15:]) or "Simulator produced no output")
            finally:
                if device.poll() is None:
                    try:
                        device.communicate(b"quit\n", timeout=10)
                    except subprocess.TimeoutExpired:
                        device.kill()
                        device.wait()
        if device.returncode:
            raise RuntimeError(f"Simulator exited with status {device.returncode}")
        for phase in phases:
            image = screen.with_name(f"show5-turn-{phase}.png").read_bytes()
            if image[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", image[16:24]) != (960, 480):
                raise ValueError(f"Incorrect Show 5 image for {phase}")
        print("Rendered all five conversation phases on the Show 5 simulator.")


if __name__ == "__main__":
    main(*sys.argv[1:])
