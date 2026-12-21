"""Build the portable setup from the reviewed file list, with reproducible ZIP metadata."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

REPO = Path(__file__).resolve().parents[1]
APP = REPO / "mochi_setup"
ROOM = "www/heymochi/"
BLUEPRINT = "blueprints/automation/heymochi/"


def payload_files():
    files = [ROOM + f for f in (
        "index.html", "mochi.js", "mimik.js", "haus.js", "gegenstaende.js", "tageslicht.js",
        "weihnachten.js", "geschichten.js", "zimmer.js", "zimmer.css", "setup.html", "setup.css", "setup.js",
        "wake/hey_mochi.json", "wake/hey_mochi.tflite", "assets/haus/mochi.png",
    )]
    rooms = ("winterstube", "schlafzimmer", "kueche", "bad", "waschraum", "garage", "simulator")
    sprites = ("auge-links", "auge-rechts", "koerper", "buch", "kissen", "kuehlschrank", "teetisch", "teeschale")
    for image in (*rooms, *(r + "-klein" for r in rooms), *(r + "-fest" for r in rooms),
                  *(r + "-fest-klein" for r in rooms), *sprites):
        files.append(ROOM + "assets/haus/" + image + ".webp")
    for cue in ("abhaken", "kalender", "notieren", "zuhoeren", "schneidebrett", "wecklaut", "glocke-c", "glocke-e", "glocke-g"):
        files.append(ROOM + "assets/toene/" + cue + ".wav")
    for name in ("winterstube", "zimmer_oeffnen", "aufgaben_und_kalender",
                 "himmel", "nach_echtzeit", "setup_update"):
        files.append(BLUEPRINT + name + ".yaml")
    return sorted(files)


def generated_file(path, data, refresh):
    if path.is_file() and path.read_bytes() == data:
        return
    if not refresh:
        raise ValueError(f"Regenerate {path.relative_to(REPO)} with --refresh")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def fingerprint(page, directory):
    def hashed(match):
        name = match[1]
        digest = hashlib.sha256((directory / name).read_bytes()).hexdigest()[:16]
        return f'"{name}?v={digest}"'

    return re.sub(r'"([a-z0-9_-]+\.(?:css|js))(?:\?v=[a-zA-Z0-9.]+)?"', hashed, page)


def build(out, refresh):
    paths = payload_files()
    web = APP / "payload" / ROOM
    for name in ("index.html", "setup.html"):
        page = web / name
        generated_file(page, fingerprint(page.read_text(), web).encode(), refresh)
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
    live = REPO / "live"
    # Keep the native turn renderer in step with the browser. Node is needed
    # only to regenerate motion data after changing the animation sources.
    poses = live / "mochi_turn_display/poses.json"
    digest = hashlib.sha256()
    for name in ("mochi.js", "mimik.js", "haus.js", "weihnachten.js", "geschichten.js"):
        digest.update((web / name).read_bytes())
    if refresh:
        generated_file(poses, subprocess.check_output(
            ["node", str(REPO / "scripts/turn-poses.cjs"), str(web)]), True)
    if json.loads(poses.read_text())["source"] != digest.hexdigest():
        raise ValueError("Regenerate the display poses with --refresh")
    app_files = {
        "mochi_realtime": ("character.py", "live_pcm.py", "live_voice.py", "motion.py",
                           "speech_level.py", "listening.py", "cues.json"),
        "mochi_turn_display": ("house.py", "animation.py", "poses.json"),
    }
    for app, sources in app_files.items():
        base = "live/addons/" + app + "/"
        for name in ("config.yaml", "CHANGELOG.md", "Dockerfile", "server.py", *sources):
            content[base + name] = (live / app / name).read_bytes()
    base = "live/addons/mochi_turn_display/"
    display = live / "mochi_turn_display"
    for source, dest, pattern in ((display / "frames", "frames/", "*.jpg"),
                                  (display / "sprites", "sprites/", "pose-*.png"),
                                  (display / "sprites", "sprites/", "wake_*.png"),
                                  (REPO / "frames", "sprites/", "*.png")):
        for image in sorted(source.glob(pattern)):
            content[base + dest + image.name] = image.read_bytes()
    for path in paths:
        if path.startswith(ROOM) and not path.startswith((ROOM + "setup", ROOM + "wake/")):
            content[base + "web/" + path[len(ROOM):]] = content["payload/" + path]
    index = base + "web/index.html"
    version = re.search(r'^version: "([0-9]+\.[0-9]+\.[0-9]+)"$', (display / "config.yaml").read_text(), re.M)[1]
    bridge = (live / "echo.js").read_bytes()
    script = f'<script defer src="echo.js?v={hashlib.sha256(bridge).hexdigest()[:16]}"></script>'
    content[index] = content[index].replace(b"connect-src 'none'", b"connect-src 'self'").replace(
        b"</head>", f'<meta name="mochi-display-version" content="{version}">{script}</head>'.encode())
    content[base + "web/echo.js"] = bridge
    content[base + "web/version.txt"] = (version + "\n").encode()
    # Supervisor builds from each app's own directory. Keep its browser files and
    # native turn sprites byte-identical to the portable app build context.
    expected = {key[len(base):] for key in content if key.startswith((base + "web/", base + "sprites/"))}
    for path in sorted(expected):
        generated_file(display / path, content[base + path], refresh)
    actual = {p.relative_to(display).as_posix() for folder in ("sprites", "web")
              for p in (display / folder).rglob("*") if p.is_file() or p.is_symlink()}
    if actual != expected:
        raise ValueError(f"Unexpected display files: {sorted(actual - expected)}")
    for name in ("nach_echtzeit.yaml", "himmel.yaml"):
        content["live/" + BLUEPRINT + name] = content["payload/" + BLUEPRINT + name]
    content["live/README.md"] = (live / "README.md").read_bytes()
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
