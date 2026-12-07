"""Exercise the portable entry point with a synthetic HA and an empty configuration."""
import hashlib
import json
from html.parser import HTMLParser
from urllib.parse import urlsplit
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from zipfile import ZipFile


class LocalAssets(HTMLParser):
    def __init__(self, directory):
        super().__init__()
        self.directory = directory

    def handle_starttag(self, tag, attrs):
        for attr, value in attrs:
            if attr not in ("src", "href") or not value:
                continue
            url = urlsplit(value)
            if not url.scheme and url.path and not url.path.startswith("/"):
                assert (self.directory / url.path).is_file(), value


class TestHA(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert self.path == "/api/template" and "states.assist_satellite" in body["template"]
        assert self.headers["Authorization"] == "Bearer fixture"
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(self.server.devices).encode())

    def log_message(self, *args):
        pass


def check(archive):
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        with ZipFile(archive) as package:
            package.extractall(root / "kit")
        kit = root / "kit"
        web = kit / "payload/www/heymochi"
        for page in ("index.html", "setup.html"):
            LocalAssets(web).feed((web / page).read_text())
        live = kit / "live/addons/mochi_turn_display"
        live_html = (live / "web/index.html").read_text()
        LocalAssets(live / "web").feed(live_html)
        assert "connect-src 'self'" in live_html
        for path in ("web/assets/haus/kuehlschrank.webp", "frames/room.jpg",
                     "sprites/pose-mittagsschlaf.png", "sprites/wake_00.png"):
            assert (live / path).is_file(), path
        for name in ("mochi_turn_display", "mochi_realtime"):
            app = kit / "live/addons" / name
            assert (app / "config.yaml").is_file()
            for line in (app / "Dockerfile").read_text().splitlines():
                if line.startswith("COPY "):
                    for source in line.split()[1:-1]:
                        assert (app / source).exists(), source
        config = root / "ha"
        config.mkdir()
        (config / "configuration.yaml").write_text("default_config:\n")
        server = ThreadingHTTPServer(("127.0.0.1", 0), TestHA)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        def run(*extra, ok=True):
            result = subprocess.run(
                [sys.executable, "-B", str(kit / "install.py"), "--config", str(config), "--ha-url",
                 f"http://127.0.0.1:{server.server_port}", *extra],
                input="fixture\n", capture_output=True, text=True,
                env={**os.environ, "PYTHONWARNINGS": "ignore"}, timeout=15, start_new_session=True)
            assert "fixture" not in result.stdout + result.stderr
            assert (result.returncode == 0) == ok, (result.stdout, result.stderr)
            return result.stdout
        try:
            satellite = dict(id="assist_satellite.test", online=False, model="Echo Show 5 1st gen (checkers)")
            server.devices = []
            run(ok=False)
            server.devices = [satellite]
            run(ok=False)
            satellite["online"] = True
            server.devices.append({**satellite, "id": "assist_satellite.second"})
            run(ok=False)
            run("--satellite", "assist_satellite.missing", ok=False)
            assert set(p.name for p in config.iterdir()) == {"configuration.yaml"}
            run("--satellite", satellite["id"])
            server.devices.pop()
            assert "0 files" in run()
            for line in (kit / "payload.sha256").read_text().splitlines():
                digest, name = line.split("  ", 1)
                assert hashlib.sha256((config / name).read_bytes()).hexdigest() == digest
            web = config / "www/heymochi"
            page = web / "setup.html"
            page.write_text("local customization")
            run(ok=False)
            assert page.read_text() == "local customization"
            page.unlink()
            outside = root / "outside"
            outside.write_text("keep")
            page.symlink_to(outside)
            run(ok=False)
            assert outside.read_text() == "keep"
            page.unlink()
            run()
            (kit / "payload/www/heymochi/setup.html").write_text("changed after packaging")
            run(ok=False)
            assert (config / "configuration.yaml").read_text() == "default_config:\n"
        finally:
            server.shutdown()
            server.server_close()
    print("Device selection, offline refusal, install, repeat, conflict, symlink and integrity checks passed.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
