"""Publish links for the two Winterküche films and their official TikTok posts."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "docs/media"
FILMS = {"teaser": "Teaser", "trailer": "Trailer"}
BEGIN = "<!-- heymochi-films:start -->"
END = "<!-- heymochi-films:end -->"


def post_url(value):
    url = urlsplit(value.strip())
    if (url.scheme != "https" or url.netloc not in {"www.tiktok.com", "tiktok.com"}
            or not re.fullmatch(r"/@[A-Za-z0-9._]{1,24}/video/[0-9]{15,22}/?", url.path)):
        raise ValueError("Paste the public TikTok post URL in the form https://www.tiktok.com/@account/video/…")
    return "https://www.tiktok.com" + url.path.rstrip("/")


def media_tag():
    digest = hashlib.sha256()
    for name in FILMS:
        digest.update(hashlib.sha256((MEDIA / "videos" / (name + ".mp4")).read_bytes()).digest())
    return "winterkueche-" + digest.hexdigest()[:16]


def update(clip, link):
    store = MEDIA / "tiktok.json"
    posts = json.loads(store.read_text())
    if not isinstance(posts, dict) or set(posts) - FILMS.keys():
        raise ValueError("Unexpected post list")
    if link:
        posts[clip] = post_url(link)
    posts = {key: post_url(url) for key, url in posts.items()}
    tag = media_tag()
    release = "https://github.com/bitvive/HeyMochi/releases/download/" + tag
    posters, captions = [], []
    for name, label in FILMS.items():
        seconds = subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", MEDIA / "videos" / (name + ".mp4")], text=True)
        duration = f"{round(float(seconds))} s"
        mp4 = f"{release}/HeyMochi-{label}.mp4"
        player = posts.get(name, mp4)
        posters.append(f'[<img alt="{label} · {duration}" width="198" src="docs/media/videos/{name}.webp">]({player})')
        links = [f"[{label} · {duration} · MP4]({mp4})"]
        if name in posts:
            links.append(f"[Auf TikTok ansehen]({posts[name]})")
        captions.append(" · ".join(links))
    block = "\n".join([BEGIN, "", "## Winterküche", "",
                       "A snowy evening with Mochi, a bowl of udon and a nearly empty jar of miso. Both films are in German.", "",
                       "| Teaser | Trailer |", "| --- | --- |", "| " + " | ".join(posters) + " |",
                       "| " + " | ".join(captions) + " |", "",
                       "[Bildergalerie · Kampagne, sechs Zimmer und Animationen](docs/media/README.md)", "", END])
    readme = ROOT / "README.md"
    content = readme.read_text()
    if content.count(BEGIN) != 1 or content.count(END) != 1 or content.index(BEGIN) >= content.index(END):
        raise ValueError("Missing or ambiguous film section")
    updated = content[:content.index(BEGIN)] + block + content[content.index(END) + len(END):]
    readme.write_text(updated)
    store.write_text(json.dumps(posts, indent=2, sort_keys=True) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", action="store_true")
    parser.add_argument("--clip", choices=FILMS)
    parser.add_argument("--post-url")
    args = parser.parse_args()
    if args.tag:
        print(media_tag())
    elif args.post_url and not args.clip:
        parser.error("--post-url requires --clip")
    else:
        update(args.clip, args.post_url)
