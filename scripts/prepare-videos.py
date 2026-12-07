"""Prepare the two finished campaign exports for the public gallery (requires FFmpeg)."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

DEST = Path(__file__).resolve().parents[1] / "docs/media/videos"
FILMS = (("Teaser", "1.8"), ("Trailer", "9.0"))


def digest(path):
    checksum = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            checksum.update(chunk)
    return checksum.hexdigest()


def prepare(source_dir):
    receipt = DEST / "exports.json"
    previous = json.loads(receipt.read_text()) if receipt.exists() else {}
    current = {}
    with tempfile.TemporaryDirectory(dir=DEST) as temp:
        stage = Path(temp)
        for label, poster_time in FILMS:
            key = label.lower()
            source = source_dir / ("Hey-Mochi-" + label + ".mp4")
            if source.is_symlink() or not source.is_file():
                raise ValueError(f"Missing final {label} MP4")
            current[key] = digest(source)
            if (previous.get(key) == current[key] and (DEST / (key + ".mp4")).is_file()
                    and (DEST / (key + ".webp")).is_file()):
                continue
            target = stage / (key + ".mp4")
            subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", source,
                            "-map", "0:v:0", "-map", "0:a:0", "-map_metadata", "-1", "-map_chapters", "-1",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-threads", "4",
                            "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", target], check=True)
            poster = stage / (key + ".webp")
            subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-ss", poster_time, "-i", target,
                            "-map_metadata", "-1", "-frames:v", "1", "-vf", "scale=432:768",
                            "-c:v", "libwebp", "-quality", "91", poster], check=True)
            if digest(source) != current[key] or not poster.is_file():
                raise ValueError(f"{label} export is incomplete or changed during processing")
        for path in stage.iterdir():
            path.replace(DEST / path.name)
        pending = stage / "exports.json"
        pending.write_text(json.dumps(current, indent=2, sort_keys=True) + "\n")
        pending.replace(receipt)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export_dir", type=Path)
    prepare(parser.parse_args().export_dir)
