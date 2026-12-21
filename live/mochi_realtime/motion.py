"""Send only animation cues to the local display. The audio path never waits for a display."""
import asyncio
from array import array
import math
import sys
import json
from pathlib import Path
import socket
import time

SHARED = Path("/share/mochi")
# Only local, known states are turned into model instructions.
ACTIONS = {
    "luftballon": "einen Luftballon einfangen",
    "schweben": "am Ballon schweben",
    "andrehen": "einen Kreisel andrehen",
    "taumeln": "mit dem Kreisel taumeln",
    "wenden": "einen Pfannkuchen wenden",
    "tuerme": "einen Frühstücksturm balancieren",
    "giessen": "einen Keimling gießen",
    "aufbluehen": "eine Blüte begrüßen",
    "ente": "mit einer Badeente um die Wette schwimmen",
    "schaum": "eine Schaumkrone tragen",
    "fernrohr": "durch ein Fernrohr schauen",
    "sternbild": "ein Sternbild zeichnen",
    "schaefchen": "drei Schäfchen zählen",
    "wolke": "auf einer Wolke dösen",
    "wolle": "ein Wollknäuel jagen",
    "schal": "einen Schal anprobieren",
    "sockenpuppe": "eine Sockenpuppe überraschen",
    "duett": "mit der Sockenpuppe ein Duett spielen",
    "aufziehen": "ein Spielzeugauto aufziehen",
    "rampe": "das Spielzeugauto über die Rampe springen lassen",
    "loeten": "eine kleine Platine löten",
    "entwickeln": "dein Programm am Schreibtisch testen",
    "simrig": "eine Proberunde im Rennsimulator fahren",
    "baumschmuck": "den Weihnachtsbaum schmücken", "einpacken": "ein Geschenk einpacken",
    "zimtsterne": "Zimtsterne mit Zuckerguss verzieren", "kakao": "Festtagskakao rühren",
    "lichterschiff": "kleine Schwimmlichter aussetzen", "schneeblasen": "Schneeflockenblasen pusten",
    "sternenlicht": "die Papiersterne aufleuchten lassen", "schneekugel": "die Schneekugel schütteln",
    "stiefel": "Weihnachtsstrümpfe mit Süßigkeiten füllen", "muetze": "eine Zipfelmütze anprobieren",
    "beladen": "Geschenke aufs Autodach laden", "glocken": "Weihnachtsglöckchen läuten",
    "kochen": "Gemüse für deine Suppe schneiden", "ruehren": "die Suppe umrühren",
    "baden": "im warmen Ofuro baden", "yuzu": "eine schwimmende Yuzu anstupsen",
    "schlafen": "schlafen", "mittagsschlaf": "Mittagsschlaf halten", "strecken": "dich strecken",
    "sterne": "aus dem Fenster schauen", "waesche": "dein Tuch falten", "socken": "Socken sortieren",
    "polieren": "dein mintgrünes Auto putzen", "origami": "einen Papierflieger falten",
    "tee": "Tee trinken", "lesen": "lesen", "schnee": "am Fenster sitzen", "ruhen": "ruhen",
    "huepfen": "herumhüpfen", "aufwachen": "verschlafen blinzeln",
}
ROOMS = {"winterstube":"Wohnzimmer", "kueche":"Küche", "schlafzimmer":"Schlafzimmer",
         "bad":"Badezimmer", "waschraum":"Waschraum", "garage":"Garage", "simulator":"Simulatorraum"}


def scene_context():
    try:
        scene = json.loads((SHARED / "szene.json").read_text())
        age = time.time() - scene["at"]
        if not 0 <= age < 120 and not (0 <= age < 3605 and scene["id"] == "mittagsschlaf"
                                      and scene["schlafBis"] > time.time() * 1000):
            return ""
        room, action = ROOMS[scene["room"]], ACTIONS[scene["id"]]
    except (OSError, ValueError, KeyError, TypeError):
        return ""
    mood = " Du wirst gerade geweckt und klingst kurz verschlafen, vielleicht ein wenig muffelig, dann aufmerksam." if scene["id"] in ("schlafen", "mittagsschlaf") else ""
    return (f"Du bist in diesem Zimmer deines Hauses: {room}. Hier hörst du zu und antwortest. "
            f"Für das Gespräch unterbrichst du kurz diese Tätigkeit: {action}.{mood} "
            "Wenn du danach gefragt wirst, antworte aus dieser Szene heraus.")


def rhythm(pcm):
    """40 ms accents of outgoing audio. Only their scalar amplitudes leave the relay."""
    samples = array("h", pcm)
    if sys.byteorder != "little":
        samples.byteswap()
    result = []
    for i in range(0, min(len(samples), 64*960), 960):
        window = samples[i:i+960]
        rms = math.sqrt(math.sumprod(window,window)/len(window))
        result.append(round(min(1, max(0, (rms-120)/3400)), 2))
    return result


class VoiceMotion:
    def __init__(self):
        self.socket = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
        self.socket.setblocking(False)
        self.loop = asyncio.get_running_loop()
        self.end = 0
        self.timer = None
        self.focus_at = float("-inf")
        self.preview = False
        self.response = None
        self.cancelled = False
        self.phase = None
        self.mood = None
        self.select("listening")

    def send(self, **cue):
        try:
            self.socket.sendto(json.dumps(cue).encode(), str(SHARED / "stimme.sock"))
        except OSError:
            pass

    def attend(self, evidence):
        # Boolean on the private, local display socket only. No level, words,
        # sound samples, room data or browser state. Bursts coalesce.
        now = self.loop.time()
        if self.phase != "listening":
            return
        # The display may anticipate a pause, but only the Show commits audio.
        # Count PCM windows so that a stalled network cannot look like silence.
        if self.focus_at != float("-inf") and evidence.last_speech >= 0:
            gap = len(evidence.levels) - 1 - evidence.last_speech
            if self.preview and gap < 4:
                self.preview = False
                self.send(phase="listening")
            elif not self.preview and gap >= 22:
                self.preview = True
                self.send(phase="processing")
        if now-self.focus_at >= .14 and evidence.attending():
            self.focus_at = now
            self.send(focus=True)

    def select(self, phase):
        if self.timer:
            self.timer.cancel()
            self.timer = None
        if self.preview:
            self.preview = False
            if phase == "listening":
                self.send(phase=phase)
                self.focus_at = float("-inf")
        if phase != self.phase:
            if phase == "responding" and self.mood:
                self.send(phase=phase, mood=self.mood)
            else:
                self.send(phase=phase)
            self.mood = None
            self.focus_at = float("-inf")
            self.phase = phase

    def observe(self, event, *, from_echo, samples=0, energy=0, pcm=None):
        kind = event.get("type")
        if from_echo and kind == "input_audio_buffer.clear" and self.phase == "listening":
            self.select("listening")
            self.focus_at = float("-inf")
        if kind == "response.cancel" and event.get("response_id") not in (None, self.response):
            return
        if kind in ("response.cancel", "conversation.item.truncate", "input_audio_buffer.speech_started"):
            # A spoken stop can close the socket without another response.done.
            self.send(activity=None)
            self.cancelled = True
            self.end = 0
            self.select("listening")
        elif (from_echo and kind in ("input_audio_buffer.commit", "response.create")) or kind == "input_audio_buffer.speech_stopped":
            self.select("processing")
        elif kind == "response.created":
            self.cancelled = False
            self.response = event.get("response", {}).get("id")
        elif not from_echo and not self.cancelled and event.get("response_id") in (None, self.response):
            if samples:
                self.select("responding")
                start = max(self.loop.time(), self.end)
                self.end = start + samples / 24000
                levels = rhythm(pcm) if pcm else None
                self.send(beat=round(energy, 2), at=time.monotonic() + start - self.loop.time(), levels=levels)
            elif kind in ("response.output_audio.done", "response.audio.done") and self.phase == "responding":
                self.timer = self.loop.call_at(max(self.end,self.loop.time()), self.select, "listening")

    def close(self):
        self.select("idle")
        self.socket.close()
