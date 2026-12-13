"""Dashcast actor driven by the browser's sampled poses, in ground coordinates."""
from collections import namedtuple
from functools import lru_cache
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw

TABLE = json.loads(Path(__file__).with_name("poses.json").read_text())
Pose = namedtuple("Pose", TABLE["fields"])
ACTIONS = {"listening": "zuhoeren", "processing": "denken", "responding": "antworten",
           "done": "erledigt", "idle": "ruhen"}
RATE = {"idle": 1, "listening": 16, "processing": 16, "responding": 24, "done": 24}
DONE_SECONDS = 1.0
WAKE_SECONDS = 1.1


def ease(value):
    x = max(0, min(1, value))
    return x*x*(3-2*x)


def mix(start, end, amount):
    return Pose(*(a+(b-a)*amount for a, b in zip(start, end)))


def sample(action, seconds, *, once=False):
    frames = TABLE["poses"][action]
    n = len(frames)-1
    pos = max(0, seconds)*TABLE["fps"]
    pos = min(n, pos) if once else pos % n
    lower = min(int(pos), n-1)
    return mix(frames[lower], frames[lower+1], pos-lower)


def depth(y):
    return .67+max(0, min(1, (y-315)/147))*.32


def takeover(scene, now):
    """Continue between browser reports without writing position updates at frame rate."""
    if not scene:
        return sample("ruhen", 0)
    age = max(0, now-scene.get("at", now))
    t = scene.get("sekunden", 0) + (0 if scene.get("pausiert") else age)
    if scene.get("unterwegs"):
        return sample("ruhen", t)
    pose = sample(scene["id"], t)
    if "basisX" in scene:
        scene["x"] = max(90, min(867, round(scene["basisX"] + pose.dx*depth(scene["y"]))))
    return pose


def phase_pose(phase, elapsed, previous, waking, energy):
    """Interpolate joints only. Blending two pictures would double the face."""
    if phase == "listening" and waking and elapsed < WAKE_SECONDS:
        target = sample("aufwachen", elapsed*2.2/WAKE_SECONDS, once=True)
    else:
        if phase == "listening" and waking:
            elapsed -= WAKE_SECONDS
            previous = sample("aufwachen", 2.2, once=True)
        if phase == "done":
            target = sample("erledigt", elapsed*2.8/DONE_SECONDS, once=True)
            target = target._replace(lift=target.lift*.78)
        else:
            target = sample(ACTIONS[phase], elapsed)
        if phase == "responding":
            target = target._replace(stretch=target.stretch+.035*energy,
                                     eyeH=target.eyeH+.038*energy)
    if previous is not None and elapsed < .16:
        return mix(previous, target, ease(elapsed/.16))
    return target


@lru_cache(maxsize=6)
def layer(folder, name):
    with Image.open(folder/(name+".webp")) as source:
        return source.convert("RGBA")


@lru_cache(maxsize=24)
def scaled_eye(folder, name, width, height):
    # Gaze changes every frame, but the rounded dimensions often stay fixed.
    # Keep only a small set of immutable layers (about 1 MiB at 100 × 100).
    return layer(folder, name).resize((width, height), Image.Resampling.BILINEAR)


def face(folder, a):
    """Compose the eyes at source resolution before the single body transform."""
    body = layer(folder, "koerper").copy()
    draw = ImageDraw.Draw(body)
    for name, anchor, height in (("auge-links", -39.1, a.eyeH+a.asym),
                                 ("auge-rechts", 39.7, a.eyeH-a.asym)):
        openness = max(0, a.lids*height)
        cx = 180+1.8*(anchor+a.gazeX)
        cy = 336+1.8*(-124.4+a.gazeY+12*(1-openness))
        ink = 1-ease((openness-.065)/.19)
        if ink < 1:
            w, h = round(97.2*a.eyeW), max(1, round(97.2*openness))
            eye = scaled_eye(folder, name, w, h)
            if ink:
                eye = eye.copy()
                eye.putalpha(eye.getchannel("A").point(lambda x: x*(1-ink)))
            body.alpha_composite(eye,(round(cx-w/2),round(cy-h/2)))
        if ink:
            curve = (5-16*a.happy)*max(0,1-openness/.22)
            points = [(cx+36*(2*u-1),cy+1.8*(1+2*u*(1-u)*(curve-1)))
                      for u in (i/12 for i in range(13))]
            draw.line(points,fill=(20,16,25),width=max(1,round(7*ink)),joint="curve")
    return body


def render(tile, folder, x, y, scale, pose, phase, seconds, energy, water=False, cushion=False):
    a = pose
    bottom = y-scale*(a.lift+(14 if cushion else 0))
    sx, sy = scale/1.8/math.sqrt(a.stretch), scale/1.8*a.stretch
    angle = math.radians(a.angle)
    co, sn = math.cos(angle), math.sin(angle)
    matrix = (co/sx, sn/sx, 180-(co*x+sn*bottom)/sx,
              -sn/sy, co/sy, 336+(sn*x-co*bottom)/sy)
    actor = face(folder, a).transform(tile.size, Image.Transform.AFFINE, matrix, Image.Resampling.BILINEAR)
    draw = ImageDraw.Draw(tile, "RGBA")
    if water:
        # Keep the front rim of the ofuro in front of Mochi while he listens.
        edge = [(i, y-31-.00048*(i-x)**2) for i in range(0,tile.width+9,8)]
        ImageDraw.Draw(actor).polygon(edge+[(tile.width,tile.height),(0,tile.height)],fill=(0,0,0,0))
    elif not cushion:
        width = 64*scale*(1-a.lift/280)
        draw.ellipse((x-width,y-4*scale,x+width,y+6*scale),fill=(59,40,40,45))
    tile.paste(actor,(0,0),actor)
    if phase in ("responding","listening"):
        talk = phase == "responding"
        for i in range(3):
            pulse = .5+.5*math.sin(math.tau*(seconds*(2.06 if talk else .28)-i*.18))
            amp = (5+12*pulse+7*energy) if talk else (5+8*pulse)
            xx, yy = x+(88+i*9)*scale, y-(135+2*i)*scale
            line = (xx,yy,xx,yy-amp*scale)
            opacity = round((.5+.45*pulse)*ease(seconds/.10)*255)
            draw.line(line,fill=(121,96,80,opacity),width=max(2,round(6*scale)))
            draw.line(line,fill=(255,233,185,opacity),width=max(1,round(3*scale)))
    if phase == "done" and a.sparkle>.01:
        for xx, yy, radius in ((104,-132,8),(-92,-169,6)):
            r = radius*a.sparkle*scale
            cx,cy = x+xx*scale,y+(yy-18*a.sparkle)*scale
            draw.polygon([(cx,cy-r),(cx+.22*r,cy-.25*r),(cx+r,cy),(cx+.22*r,cy+.25*r),
                          (cx,cy+r),(cx-.22*r,cy+.25*r),(cx-r,cy),(cx-.22*r,cy-.25*r)],
                         fill=(255,223,138),outline=(172,121,75))
