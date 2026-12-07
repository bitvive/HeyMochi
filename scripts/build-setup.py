"""Build the portable setup from the reviewed file list, with reproducible ZIP metadata."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

REPO = Path(__file__).resolve().parents[1]
APP = REPO / "mochi_setup"
ROOM = "www/heymochi/"
BLUEPRINT = "blueprints/automation/heymochi/"


def payload_files():
    files = [ROOM + f for f in (
        "index.html", "mochi.js", "haus.js", "gegenstaende.js", "tageslicht.js",
        "zimmer.js", "zimmer.css", "setup.html", "setup.css", "setup.js",
        "wake/hey_mochi.json", "wake/hey_mochi.tflite", "assets/haus/mochi.png",
    )]
    rooms = ("winterstube", "schlafzimmer", "kueche", "bad", "waschraum", "garage")
    sprites = ("auge-links", "auge-rechts", "koerper", "buch", "kissen", "teetisch", "teeschale")
    for image in (*rooms, *(r + "-klein" for r in rooms), *sprites):
        files.append(ROOM + "assets/haus/" + image + ".webp")
    for cue in ("abhaken", "kalender", "notieren", "zuhoeren"):
        files.append(ROOM + "assets/toene/" + cue + ".wav")
    for name in ("winterstube", "zimmer_oeffnen", "aufgaben_und_kalender"):
        files.append(BLUEPRINT + name + ".yaml")
    return sorted(files)


def build(out, refresh):
    paths = payload_files()
    content = {}
    manifest = []
    for path in paths:
        source = APP / "payload" / path
        if source.resolve() != source:
            raise ValueError(f"Unexpected symlink: {path}")
        data = source.read_bytes()
        manifest.append(hashlib.sha256(data).hexdigest() + "  " + path)
        content["payload/" + path] = data
    # New files require an explicit review before either distribution includes them.
    extras = {p.relative_to(APP / "payload").as_posix() for p in (APP / "payload").rglob("*")
              if p.is_file() or p.is_symlink()} - set(paths)
    if extras:
        raise ValueError("Unexpected files in setup payload")
    context = ["**", "!Dockerfile", "!device.py", "!install.py", "!payload.sha256", "!payload/",
               "!payload/**/"] + ["!payload/" + p for p in paths]
    for name, lines in (("payload.sha256", manifest), (".dockerignore", context)):
        expected = "\n".join(lines) + "\n"
        if refresh:
            (APP / name).write_text(expected)
        elif (APP / name).read_text() != expected:
            raise ValueError(f"Review changes and regenerate {name} with --refresh")
    for name in ("device.py", "install.py", "payload.sha256", "DOCS.md"):
        content[name] = (APP / name).read_bytes()
    content["LICENSE"] = (REPO / "LICENSE").read_bytes()
    out.mkdir(parents=True, exist_ok=True)
    package = out / "HeyMochi-Setup.zip"
    with ZipFile(package, "w") as archive:
        for name, data in sorted(content.items()):
            info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED)
    digest = hashlib.sha256(package.read_bytes()).hexdigest()
    package.with_suffix(".zip.sha256").write_text(f"{digest}  {package.name}\n")
    print(f"{package.name}: {len(content)} files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=REPO / "dist")
    parser.add_argument("--refresh", action="store_true", help="Update the reviewed package manifests")
    args = parser.parse_args()
    build(args.out, args.refresh)
