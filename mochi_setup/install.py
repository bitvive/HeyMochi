"""Install the reviewed Mochi payload in a local Home Assistant configuration."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile

from device import check

ROOT = Path(__file__).resolve().parent
RECEIPT = ".heymochi-setup.json"
PREFIXES = ("www/heymochi/", "blueprints/automation/heymochi/")
# The 0.3.1 ZIP shipped this optional blueprint outside the installer's receipt.
LEGACY_SKY = {"blueprints/automation/heymochi/himmel.yaml":
              "68550181a8db409960e2e8655df086eaf28fcd4521a4f008a0f25441d961ba13"}


def checksum(data):
    return hashlib.sha256(data).hexdigest()


def validate_entries(entries):
    if not isinstance(entries, dict) or "www/heymochi/setup.html" not in entries:
        raise ValueError("Incomplete setup file list")
    for name, digest in entries.items():
        if (not isinstance(digest, str) or not re.fullmatch(r"[a-f0-9]{64}", digest)
                or not re.fullmatch(r"[a-z0-9_./-]+", name)
                or not name.startswith(PREFIXES)
                or any(part in ("", ".", "..") for part in name.split("/"))):
            raise ValueError("Invalid setup file list")
    return entries


def manifest():
    entries = {}
    for line in (ROOT / "payload.sha256").read_text().splitlines():
        digest, name = line.split("  ", 1)
        if name in entries:
            raise ValueError("Invalid payload manifest")
        entries[name] = digest
    return validate_entries(entries)


def atomic_write(path, data, mode):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as pending:
        temp = Path(pending.name)
    try:
        temp.write_bytes(data)
        temp.chmod(mode)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def install(config, ha_url=None, satellite=None):
    config = config.resolve(strict=True)
    if not (config / "configuration.yaml").is_file():
        raise ValueError("Choose the Home Assistant directory containing configuration.yaml")
    # Serialize both the CLI and the one-shot app, including their first install.
    lock = os.open(config, os.O_RDONLY)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX)
        receipt = config / RECEIPT
        if receipt.is_symlink() or (receipt.exists() and not receipt.is_file()):
            raise ValueError("Invalid setup receipt")
        previous = validate_entries(json.loads(receipt.read_text())) if receipt.exists() else {}
        if not previous:
            check(ha_url, satellite)
        entries = manifest()
        changes = {}
        removals = []
        for name in sorted(previous.keys() | entries.keys()):
            target = config / name
            if target.resolve() != target or (target.exists() and not target.is_file()):
                raise ValueError(f"Unexpected installation path: {name}")
            if name not in entries:
                # Retired package files may since have become local customizations.
                if target.exists() and checksum(target.read_bytes()) == previous[name]:
                    removals.append(target)
                continue
            digest = entries[name]
            source = ROOT / "payload" / name
            data = source.read_bytes()
            if source.resolve() != source or checksum(data) != digest:
                raise ValueError(f"Package verification failed: {name}")
            if target.exists():
                old = checksum(target.read_bytes())
                if old == digest:
                    continue
                if old != previous.get(name, LEGACY_SKY.get(name)):
                    raise ValueError(f"Local file differs. Move it aside before retrying: {name}")
            changes[target] = data
        # A retry recognizes files already written if the process was interrupted.
        for path, data in changes.items():
            atomic_write(path, data, 0o644)
        for path in removals:
            path.unlink()
        if previous != entries:
            atomic_write(receipt, json.dumps(entries, indent=2).encode(), 0o600)
        print(f"Installed or updated {len(changes)} files. Open /local/heymochi/setup.html in Home Assistant.")
        print("If www was just created, restart Home Assistant first.")
    finally:
        os.close(lock)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True, help="Home Assistant configuration directory")
    parser.add_argument("--ha-url", help="Origin of your Home Assistant (standalone installation)")
    parser.add_argument("--satellite", help="Entity ID when several TECHO5 units are paired")
    try:
        args = parser.parse_args()
        install(args.config, args.ha_url, args.satellite)
    except (OSError, ValueError) as error:
        sys.exit(str(error))
