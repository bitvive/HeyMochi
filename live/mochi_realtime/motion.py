"""Send only animation cues to the local display. The audio path never waits for a display."""
import asyncio
import json
from pathlib import Path
import socket
import time

SHARED = Path("/share/mochi")
# Only local, known states are turned into model instructions.
ACTIONS = {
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
         "bad":"Badezimmer", "waschraum":"Waschraum", "garage":"Garage"}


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
    mood = " Du wirst gerade geweckt und klingst kurz verschlafen, dann aufmerksam." if scene["id"] in ("schlafen", "mittagsschlaf") else ""
    return (f"Du bist in diesem Zimmer deines Hauses: {room}. Hier hörst du zu und antwortest. "
            f"Für das Gespräch unterbrichst du kurz diese Tätigkeit: {action}.{mood} "
            "Wenn du danach gefragt wirst, antworte aus dieser Szene heraus.")


class VoiceMotion:
    def __init__(self):
        self.socket = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
        self.socket.setblocking(False)
        self.loop = asyncio.get_running_loop()
        self.end = 0
        self.timer = None
        self.response = None
        self.cancelled = False
        self.phase = None
        self.select("listening")

    def send(self, **cue):
        try:
            self.socket.sendto(json.dumps(cue).encode(), str(SHARED / "stimme.sock"))
        except OSError:
            pass

    def select(self, phase):
        if self.timer:
            self.timer.cancel()
            self.timer = None
        if phase != self.phase:
            self.send(phase=phase)
            self.phase = phase

    def observe(self, event, *, from_echo, samples=0, energy=0):
        kind = event.get("type")
        if kind in ("response.cancel", "conversation.item.truncate", "input_audio_buffer.speech_started"):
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
                self.send(beat=round(energy, 2), at=time.monotonic() + start - self.loop.time())
            elif kind in ("response.output_audio.done", "response.audio.done") and self.phase == "responding":
                self.timer = self.loop.call_at(max(self.end,self.loop.time()), self.select, "listening")

    def close(self):
        self.select("idle")
        self.socket.close()
