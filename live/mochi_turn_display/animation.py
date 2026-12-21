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
RATE = {"idle": 4, "listening": 24, "processing": 24, "responding": 30, "done": 30}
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


def listen(target, focus, nod):
    # The eyes find the speaker before the body leans in. A single dip after
    # a phrase is independent of head tilt and never interrupts a blink.
    eyes = min(1, focus * 1.65)
    return target._replace(
        gazeX=target.gazeX*(1-.82*eyes), gazeY=target.gazeY-2.8*eyes+3.1*nod,
        turn=target.turn*(1-.72*focus), pitch=target.pitch-.17*eyes+.27*nod,
        angle=target.angle*(1-.38*focus), stretch=target.stretch+.024*focus-.052*nod,
        jowl=target.jowl+.62*nod, flex=target.flex-.08*nod,
        eyeH=target.eyeH+.049*eyes-.042*nod, smile=min(1,target.smile+.27*nod),
        shine=min(1,target.shine+.26*eyes), blush=min(1,target.blush+.13*nod))


def phase_pose(phase, elapsed, previous, waking, energy, mood=None, trailing=None,
               *, mirror=False, focus=0, nod=0):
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
            action = ACTIONS[phase]
            if phase == "responding" and mood and "reply_"+mood in TABLE["poses"]:
                if mood in ("sanft", "sachlich") or elapsed < 1.53:
                    action = "reply_"+mood
            target = sample(action, elapsed)
        if mirror and phase in ("listening","processing"):
            target = target._replace(**{k:-getattr(target,k) for k in
                ("gazeX","angle","turn","wink","asym","sway","crown","skew")})
        if phase == "listening" and (focus or nod):
            target = listen(target, focus, nod)
        if phase == "responding":
            trailing = energy if trailing is None else trailing
            # An onset reaches the eyes, then the torso, then the soft cheeks.
            accent = energy-trailing
            calm = .62 if mood in ("sanft", "sachlich") else 1
            target = target._replace(
                stretch=target.stretch+calm*(.031*energy+.028*accent-.015*target.syllable),
                eyeH=target.eyeH+.044*energy,
                pitch=target.pitch-.23*accent, gazeY=target.gazeY-1.6*accent,
                puff=target.puff+.38*trailing-.19*target.syllable,
                jowl=target.jowl+2.7*accent, flex=target.flex+.19*accent,
                shine=min(1, target.shine+.31*energy))
    if previous is not None and elapsed < .23:
        body = mix(previous, target, ease(elapsed/.23))
        eye = ease(elapsed/.115)
        return body._replace(**{k:getattr(previous,k)*(1-eye)+getattr(target,k)*eye
                                for k in ("gazeX","gazeY","lids","eyeH","eyeW","asym","skew")})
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


# The web build exports the 288 basis points in ground coordinates. Leave a
# gutter for the cheeks to bulge beyond the original 360 px sprite on impact.
SCALE, CX, CY = 1.8, 217, 342
SIZE = 2*CX, CY+8
INK = (33, 25, 39)


@lru_cache(maxsize=1)
def dough():
    """A fixed light field. Only its silhouette and rim change from frame to frame."""
    # Premultiplied alpha avoids converting the full canvas for every affine warp.
    light = Image.new("RGBa", SIZE, "#cab6d2")
    paint = ImageDraw.Draw(light)
    stops = [(0, (255, 254, 250)), (.52, (255, 250, 247)), (.72, (248, 237, 241)),
             (.91, (222, 208, 227)), (1, (191, 172, 203))]
    for (p, color), (q, end) in reversed(list(zip(stops, stops[1:]))):
        for i in range(round(210*q), round(210*p)-1, -1):
            t = i/210
            r = SCALE*(9+104*t)
            x, y = CX-SCALE*26*(1-t), CY-SCALE*(141-38*t)
            shade = tuple(round(u+(v-u)*(t-p)/(q-p)) for u, v in zip(color, end))
            paint.ellipse((x-r, y-r, x+r, y+r), shade)
    return light


def silhouette(a):
    stress = max(-.7, min(1, (1-a.stretch)*4))
    lean = math.sin(math.radians(a.angle))*92/97/a.stretch**1.5
    spread, wave = .62*stress+.54*a.puff, a.roll+.64*stress
    points = []
    for x, y, cheek, ripple, weight, dimple, press, base, top, mass, flex in TABLE["contour"]:
        xx = x+cheek*spread+ripple*wave+a.sway*weight+a.crown*top+a.flex*flex
        if a.side*x > 0:
            xx -= press*abs(a.side)
        yy = y+dimple*a.dent-lean*x*base+mass*(a.jowl+.024*x*a.turn)+top*1.7*a.flex
        points.append((CX+SCALE*xx, CY+SCALE*yy))
    return points


@lru_cache(maxsize=24)
def blush_layer(puff, blush):
    radius = round(38+10*puff/6)
    height = round(radius*(.6+.18*blush/6))
    size = 2*radius, 2*height
    glow = Image.new("RGBA", size, "#ff928c")
    alpha = Image.radial_gradient("L").resize(size, Image.Resampling.BILINEAR)
    glow.putalpha(alpha.point(lambda v: round((1-ease((v-28)/154))*(175+12*blush))))
    if blush:
        draw = ImageDraw.Draw(glow)
        for dx in (-9, 0, 9):
            draw.line((radius+dx+2, height-5, radius+dx-3, height+5),
                      (233, 97, 102, min(255, 150+20*blush)), width=3)
    return glow.convert("RGB"), glow.getchannel("A")


def iris(folder, name, a, sign, w, h, opacity):
    """Clip the original iris between moving lids in normalised coordinates."""
    eye = scaled_eye(folder, name, w, h).copy()
    draw = ImageDraw.Draw(eye)
    tilt = sign*a.slant*14
    top = -28+30*a.upper+10*abs(a.slant)
    bottom = 28-17*a.smile
    if h < .35*97 and a.small < .2:
        draw.ellipse((w*.035, h*.035, w*.965, h*.965), INK)
    elif top > -16:
        draw.ellipse((.24*w, .08*h+h*(top+27+.35*tilt)/54,
                      .39*w, .20*h+h*(top+27+.35*tilt)/54), "white")
    if a.stars > .01:
        points = []
        for i in range(10):
            r = a.stars*(.37 if i % 2 == 0 else .19)
            points.append((w*(.5+r*math.sin(math.tau*i/10)), h*(.52-r*math.cos(math.tau*i/10))))
        draw.polygon(points, "#ffdc77")
    if a.hearts > .01:
        heart = ((0, .92), (-.8, .14), (-1, -.4), (-.84, -.8), (-.36, -.9), (0, -.54),
                 (.36, -.9), (.84, -.8), (1, -.4), (.8, .14))
        draw.polygon([(w*(.5+x*a.hearts/3), h*(.5+y*a.hearts/3)) for x, y in heart], "#ff8198")
    if a.shine > .12:
        r = w*.065*min(a.shine, 1)
        x, y = (.24-.055*a.turn)*w, (.63-.055*a.pitch)*h
        draw.ellipse((x-r, y-r, x+r, y+r), "white")
    if top > -27 or bottom < 27:
        upper, lower = [], []
        for j in range(33):
            x = j/32
            upper.append((x*w, h*(27+top+tilt*(1-2*x)-10*x*(1-x))/54))
            lower.append((x*w, h*(32+bottom-28*x*(1-x))/54))
        draw.polygon([(0, -1), *upper, (w, -1)], (0, 0, 0, 0))
        draw.polygon([(0, h), *lower, (w, h)], (0, 0, 0, 0))
        if top > -16:
            draw.line(upper, INK, width=max(1, round(h*.035)))
    if opacity < 1:
        eye.putalpha(eye.getchannel("A").point(lambda x: x*opacity))
    return eye


def closed_eye(draw, cx, cy, sign, a, ink):
    pinch = a.pinch
    curve = (11-30*a.happy)*(1-pinch)
    points = []
    for u in range(-10, 11):
        t = abs(u)/10
        x = (20-2*pinch)*t-16*pinch*(1-t)
        y = .5*curve*(1-t*t)+t*t+pinch*t*(11 if u > 0 else -13)
        points.append((cx+SCALE*sign*(x if u <= 0 else x+38*t*(pinch-1)), cy+SCALE*y))
    width = max(1, round(SCALE*(4.8+1.6*pinch)*ink))
    draw.line(points, fill=INK, width=width, joint="curve")
    r = width/2
    for x, y in (points[0], points[-1]):
        draw.ellipse((x-r, y-r, x+r, y+r), INK)


def face(folder, a, points=None):
    """Draw the soft body and face together before one final tile transform."""
    if points is None:
        points = silhouette(a)
    body = dough().copy()
    draw = ImageDraw.Draw(body)
    edge = points+[points[0]]
    draw.line(edge, "#e1cfe3", width=17)
    draw.line(edge, "#f8edf1", width=8)
    hx = CX+SCALE*(.72*a.sway+.72*a.crown-4*a.turn)
    hy = CY+SCALE*(5*a.dent+2.2*a.pitch)
    draw.ellipse((hx-97, hy-295, hx-47, hy-278), "#ffffff")
    draw.ellipse((hx-112, hy-269, hx-99, hy-258), "#ffffff")
    blush, coverage = blush_layer(round(6*a.puff), round(6*a.blush))
    fx, fy = CX+SCALE*(.68*a.sway-6*a.side+.21*a.crown), CY+SCALE*(6*a.dent+.28*a.jowl)
    for sign, name in ((-1, "auge-links"), (1, "auge-rechts")):
        x = fx+SCALE*(sign*(61+3*a.puff-13*max(0,sign*a.side)-2*a.turn*a.turn)+a.gazeX*.32+5.6*a.turn)
        y = fy+SCALE*(-87+a.gazeY*.51+3.1*a.pitch-4*a.smile+.77*a.jowl+1.4*sign*a.turn)
        body.paste(blush, (round(x-blush.width/2), round(y-blush.height/2)), coverage)
        openness = max(0, min(1.24, min(1,max(0,a.lids+sign*a.skew))*(a.eyeH-sign*a.asym)*(1-max(0, sign*a.wink))))
        cx = fx+SCALE*(sign*(39.4-1.9*a.turn*a.turn)+.79*a.gazeX+5.9*a.turn)
        cy = fy+SCALE*(-122+.82*a.gazeY+3.8*a.pitch+12*(1-openness)+4*a.small+.7*sign*a.turn*a.pitch)
        ink = 1-ease((openness-.055)/.17)
        if ink < 1:
            size = SCALE*54*(1-.61*a.small)
            w = max(1, round(size*a.eyeW*(1-.067*sign*a.turn-.036*a.turn*a.turn)))
            h = max(1, round(size*openness*(1-.022*sign*a.turn)))
            eye = iris(folder, name, a, sign, w, h, 1-ink)
            body.paste(eye.convert("RGB"), (round(cx-w/2), round(cy-h/2)), eye)
        if ink:
            closed_eye(draw, cx, cy, sign, a, ink)
    # The contour starts on the right cheek. Connect it to the outer
    # rectangle and clear the exterior in one pass, leaving the inside opaque.
    width, height = SIZE
    bridge = (width, edge[0][1])
    draw.polygon([*edge, bridge, (width, height), (0, height), (0, 0), (width, 0), bridge], (0, 0, 0, 0))
    draw.line(edge, "#584557", width=4, joint="curve")
    return body


def render(tile, folder, x, y, scale, pose, phase, seconds, energy, water=False, cushion=False):
    a = pose
    bottom = y-scale*(a.lift+(14 if cushion else 0))
    sx, sy = scale/SCALE/math.sqrt(a.stretch), scale/SCALE*a.stretch
    angle = math.radians(a.angle)
    co, sn = math.cos(angle), math.sin(angle)
    # The Echo receives a fixed rectangle, but only resample pixels that
    # can contain the body. This also covers the larger fallback room tile.
    points = silhouette(a)
    xs = [x+co*sx*(u-CX)-sn*sy*(v-CY) for u, v in points]
    ys = [bottom+sn*sx*(u-CX)+co*sy*(v-CY) for u, v in points]
    left, top = math.floor(min(xs))-4, math.floor(min(ys))-4
    size = math.ceil(max(xs))+4-left, math.ceil(max(ys))+4-top
    matrix = (co/sx, sn/sx, CX-(co*(x-left)+sn*(bottom-top))/sx,
              -sn/sy, co/sy, CY+(sn*(x-left)-co*(bottom-top))/sy)
    # Integrate four sub-pixel samples per output pixel. Keep alpha premultiplied
    # until after the reduction so high-contrast eye and rim strokes stay steady.
    matrix = tuple(v if i in (2,5) else v*.5 for i,v in enumerate(matrix))
    actor = face(folder, a, points).transform(
        (size[0]*2,size[1]*2), Image.Transform.AFFINE, matrix, Image.Resampling.BILINEAR
    ).resize(size, Image.Resampling.BOX).convert("RGBA")
    draw = ImageDraw.Draw(tile, "RGBA")
    if water:
        # Keep the front rim of the ofuro in front of Mochi while she listens.
        edge = [(i-left, y-top-31-.00048*(i-x)**2) for i in range(0,tile.width+9,8)]
        ImageDraw.Draw(actor).polygon(edge+[(tile.width-left,actor.height),(-left,actor.height)],fill=(0,0,0,0))
    elif not cushion:
        width = 64*scale*(1-a.lift/280)/math.sqrt(a.stretch)
        for ring in range(10, 0, -1):
            w = width*(.36+.09*ring)
            h = scale*(1.9+.63*ring)
            draw.ellipse((x-w,y-h*.78,x+w,y+h),fill=(59,36,53,round((12-ring)*1.13*(1-a.lift/125))))
    tile.paste(actor,(left,top),actor)
    if phase in ("responding","listening"):
        talk = phase == "responding"
        # Put the meter beside the moving outline, including at the screen edge.
        side = -1 if x + 153*scale > tile.width and x > tile.width/2 else 1
        reach = max(100*scale, (max(xs)-x if side == 1 else x-min(xs)))
        for i in range(3):
            pulse = .5+.5*math.sin(math.tau*(seconds*(2.06 if talk else .28)-i*.18))
            amp = (5+12*pulse+7*energy) if talk else (5+8*pulse+energy*(5+4*pulse))
            xx, yy = x+side*(reach+(8+i*9)*scale), y-(145+2*i)*scale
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
