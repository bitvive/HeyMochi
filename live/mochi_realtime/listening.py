"""One TECHO5 manual input turn. Never store recordings or transcript text."""
import asyncio
from array import array
import base64
import math
import json
from pathlib import Path
import re
import sys
import uuid

import webrtcvad

FRAME = 960  # 20 ms, 24 kHz mono signed PCM16
TRANSCRIPT_WAIT = 1.4
# Only a whole, isolated fragment is suspicious. "Ob das geht?" is a question.
FRAGMENTS = {"", "ob", "hey mochi", "hey motschi", "hey mochi hey mochi"}


def load_cues():
    data = json.loads(Path(__file__).with_name("cues.json").read_text())
    refs = []
    for offsets in data["cues"].values():
        for encoded in offsets:
            vec = array("b", base64.b64decode(encoded))
            norm = math.sqrt(math.sumprod(vec, vec))
            refs.append([v/norm for v in vec])
    return data["lags"], refs


LAGS, CUES = load_cues()


def speech_frames(features, speech):
    # Compare against the whole turn, not a local peak. Speech before or
    # after a chime should reduce the score. Ignore leading/trailing silence.
    width = len(LAGS)
    norm = math.sqrt(math.sumprod(features, features))
    if not norm:
        return 0
    # Skip alignments that cannot possibly contain enough signal.
    energy = [0.0]
    for i in range(0, len(features), width):
        frame = features[i:i+width]
        energy.append(energy[-1] + math.sumprod(frame, frame))
    best, region = .88*norm, None
    # A match has to contain this much energy even at perfect correlation.
    # All cues share the same earliest possible end and latest possible
    # start. Bound the search once, including partial cues at either edge.
    required = best**2
    first_end, last_start = 1, len(energy)-2
    while first_end < len(energy) and energy[first_end] < required:
        first_end += 1
    while last_start >= 0 and energy[-1]-energy[last_start] < required:
        last_start -= 1
    for ref in CUES:
        frames = len(ref)//width
        for start in range(first_end-frames, last_start+1):
            lo, hi = max(0, start), min(start+frames, len(energy)-1)
            if energy[hi]-energy[lo] < required:
                continue
            a = features[lo*width:hi*width]
            b = ref[(lo-start)*width:(hi-start)*width]
            score = math.sumprod(a, b)
            if score > best:
                best, region = score, (start, start+frames)
    if region is None:
        return len(speech)
    # Even a loud cue must not mask a quiet word outside the match.
    left, right = region
    return sum(i < left-1 or i >= right+1 for i in speech)


class Evidence:
    def __init__(self):
        self.vad = webrtcvad.Vad(2)
        self.tail = b""
        self.levels = []
        self.features = []
        self.voiced = []

    def feed(self, pcm):
        data = self.tail + pcm
        n = len(data) // FRAME * FRAME
        self.tail = data[n:]
        for offset in range(0, n, FRAME):
            # The classifier supports 8/16/32/48 kHz. A three-sample
            # box filter before decimation leaves the provider's PCM intact.
            samples = array("h", data[offset:offset+FRAME])
            if sys.byteorder != "little":
                samples.byteswap()
            band = array("h", ((a+b+c)//3 for a,b,c in zip(
                samples[::3], samples[1::3], samples[2::3])))
            frame = band.tolist()
            rms = math.sqrt(math.sumprod(frame, frame) / len(frame))
            self.levels.append(rms)
            # Short-time autocorrelation distinguishes the pitch and rhythm
            # of our own chimes from speech with a similar volume envelope.
            level = max(1, rms)
            for lag in LAGS:
                value = math.sumprod(frame[:160-lag], frame[lag:])
                self.features.append(value / ((160-lag)*level))
            if self.vad.is_speech(band.tobytes(), 8000):
                self.voiced.append(len(self.levels)-1)

    def verdict(self):
        if not self.levels:
            return "quiet"
        floor = sorted(self.levels)[len(self.levels)//5]
        # WebRTC keeps its speech flag for a few frames after a click.
        # Count only actual energy above the floor, excluding the hangover.
        speech = [i for i in self.voiced if self.levels[i] >= max(24, 1.8*floor)]
        loud = speech_frames(self.features, speech) if len(speech) >= 3 else 0
        if loud < 3:
            return "quiet"
        if loud < 34 or loud < len(self.levels)*.12:
            return "check"
        return "clear"


class Listener:
    """Pair a manual commit with its own ASR result, never a tool continuation."""
    def __init__(self):
        self.enabled = False
        self.transcribes = False
        self.evidence = Evidence()
        self.pending = None
        self.item_id = None
        self.ready = asyncio.Event()
        self.reject = False

    def configure(self, session):
        audio = session.get("audio", {}).get("input")
        if not audio:
            return
        fmt = audio.get("format") or {}
        self.enabled = (audio.get("turn_detection", False) is None
                        and fmt.get("type") == "audio/pcm" and fmt.get("rate") == 24000)
        if self.enabled:
            transcription = audio.get("transcription")
            self.transcribes = bool(transcription)
            if transcription and transcription.get("model") == "gpt-4o-mini-transcribe":
                transcription.setdefault("language", "de")

    def observe(self, event):
        kind = event.get("type")
        if self.pending != "check":
            return True
        if kind == "input_audio_buffer.committed":
            self.item_id = event.get("item_id")
        elif self.item_id and event.get("item_id") == self.item_id:
            if kind == "conversation.item.input_audio_transcription.completed":
                words = " ".join(re.findall(r"\w+", (event.get("transcript") or "").casefold()))
                self.reject = words in FRAGMENTS
                self.ready.set()
                return not self.reject
            if kind == "conversation.item.input_audio_transcription.failed":
                self.ready.set()
            if kind == "conversation.item.input_audio_transcription.delta":
                return False
        elif kind == "error":
            self.ready.set()
        return True

    async def allow(self, event, echo, upstream):
        kind = event.get("type")
        if not self.enabled:
            return True
        if kind == "input_audio_buffer.append":
            self.evidence.feed(base64.b64decode(event["audio"], validate=True))
        elif kind == "input_audio_buffer.clear":
            self.evidence = Evidence()
            self.pending = None
        elif kind == "input_audio_buffer.commit":
            self.pending = self.evidence.verdict()
            self.evidence = Evidence()
            self.item_id = None
            self.ready.clear()
            self.reject = self.pending == "quiet"
            if self.reject:
                await upstream.send_json({"type": "input_audio_buffer.clear"})
                return False
        elif kind == "response.create" and self.pending:
            if self.pending == "check" and self.transcribes:
                try:
                    await asyncio.wait_for(self.ready.wait(), TRANSCRIPT_WAIT)
                except TimeoutError:
                    pass  # speech was detected, so a slow caption must not lose the request
            self.pending = None
            if self.reject:
                # The device already stopped its mic. Complete the turn silently,
                # also releasing a paused playback after a false interruption.
                rid = "local_" + uuid.uuid4().hex
                for status, name in (("in_progress", "created"), ("completed", "done")):
                    await echo.send_json({"type": "response." + name, "response": {
                        "id": rid, "status": status, "output": []}})
                return False
        return True
