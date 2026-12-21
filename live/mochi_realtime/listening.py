"""One TECHO5 manual input turn. Never store recordings or transcript text."""
import asyncio
from array import array
from collections import deque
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
WAKE = re.compile(r"(?:(?:hey|hi|hei) (?:mochi|motschi|motchi|moschi|moshi|motsi|motzi|mo tschi) ?){1,3}")
FRAGMENTS = {"", "ob"}


def fragment(words):
    return words in FRAGMENTS or bool(WAKE.fullmatch(words))


def normalize(text):
    return " ".join(re.findall(r"\w+", (text or "").casefold()))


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


def _cue_parts():
    # 120 ms fingerprints used only for the listening animation. Short
    # prefixes can arrive well before the final whole-turn cue rejection.
    step = len(LAGS)
    for cue in CUES:
        for i in range(0, len(cue)-5*step, step):
            fragment = cue[i:i+6*step]
            norm = math.sqrt(math.sumprod(fragment, fragment))
            if norm > .03:
                yield [value/norm for value in fragment]


CUE_PARTS = tuple(_cue_parts())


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
        self.last_speech = -1
        self.recent_voice = 0
        self.skip_cue_until = 0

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
            # A DC drift (brown noise, rumbling fan) can look like high
            # energy to a hangover frame even when the signal barely moves.
            ac = math.sqrt(max(0, rms*rms - (sum(frame)/len(frame))**2))
            self.levels.append(ac)
            # Short-time autocorrelation distinguishes the pitch and rhythm
            # of our own chimes from speech with a similar volume envelope.
            level = max(1, rms)
            for lag in LAGS:
                value = math.sumprod(frame[:160-lag], frame[lag:])
                self.features.append(value / ((160-lag)*level))
            self.recent_voice = (self.recent_voice << 1) & 4095
            if self.vad.is_speech(band.tobytes(), 8000):
                i = len(self.levels)-1
                self.voiced.append(i)
                # Speculative live speech must yield to words which follow a
                # pause. Avoid treating the VAD's silent hangover as new words.
                if ac >= max(28, 1.65*min(self.levels[max(0,i-24):i+1])):
                    self.last_speech = i
                    self.recent_voice |= 1

    def attending(self):
        # Six active windows in 240 ms. A brief click or the VAD's quiet
        # hangover can't make the actor bob. This never changes acceptance.
        if (self.recent_voice.bit_count() < 6 or not self.recent_voice & 3
                or len(self.levels) < self.skip_cue_until):
            return False
        n = len(self.levels)
        if self._cue(0, .88):
            self.skip_cue_until = n+6
            return False
        # A percussive cue may have a short gap or a soft tail. Look back
        # only if we already heard a cue, never delay unrelated speech.
        if (self.skip_cue_until and n < self.skip_cue_until+6
                and (self._cue(3, .94) or self._cue(6, .94))):
            self.skip_cue_until = n+3
            return False
        return True

    def _cue(self, back, fraction):
        end = len(self.features)-back*len(LAGS)
        count = 6*len(LAGS)
        if end < count:
            return False
        recent = self.features[end-count:end]
        threshold = fraction*math.sqrt(math.sumprod(recent, recent))
        return threshold > 0 and any(math.sumprod(recent, part) >= threshold for part in CUE_PARTS)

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
        self.serial = 0
        self.outstanding = deque()
        self.discard_ack = set()
        self.caption = ""
        self.waited = False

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
        if not self.enabled:
            return True
        kind = event.get("type")
        if kind == "input_audio_buffer.committed":
            # A clear can cross the acknowledgement for the previous commit.
            # Consume it in order, never bind it to a new question.
            serial = self.outstanding.popleft() if self.outstanding else None
            if serial == self.serial:
                self.item_id = event.get("item_id")
            elif serial in self.discard_ack:
                self.discard_ack.discard(serial)
                # The book must consume this acknowledgement in sequence too.
                # The reader deletes the stale item before forwarding anything.
                return False
        elif kind and kind.startswith("conversation.item.input_audio_transcription."):
            if not self.item_id or event.get("item_id") != self.item_id or self.reject:
                return False
            if kind.endswith((".completed", ".failed")) and self.ready.is_set():
                return False
            if kind.endswith(".completed"):
                words = normalize(event.get("transcript"))
                self.reject = ((self.pending == "check" and fragment(words))
                               or (self.pending == "clear" and bool(WAKE.fullmatch(words))))
                if not self.reject:
                    self.caption = (event.get("transcript") or "").strip()[:320]
                self.ready.set()
                return not self.reject
            if kind.endswith(".failed"):
                self.ready.set()
            if kind.endswith(".delta") and self.pending == "check":
                return False
        elif kind == "error" and self.pending:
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
            if self.pending in ("clear", "check"):
                if self.item_id:
                    await upstream.send_json({"type":"conversation.item.delete", "item_id":self.item_id})
                elif self.serial in self.outstanding:
                    self.discard_ack.add(self.serial)
            self.pending = self.item_id = None
            self.serial += 1
            self.caption = ""
            self.ready.set()
        elif kind == "input_audio_buffer.commit":
            self.serial += 1
            self.waited = False
            self.caption = ""
            self.pending = self.evidence.verdict()
            self.evidence = Evidence()
            self.item_id = None
            self.ready.clear()
            self.reject = self.pending == "quiet"
            if self.reject:
                await upstream.send_json({"type": "input_audio_buffer.clear"})
                return False
            self.outstanding.append(self.serial)
        elif kind == "response.create" and self.pending:
            if self.pending == "check" and self.transcribes:
                self.waited = True
                try:
                    await asyncio.wait_for(self.ready.wait(), TRANSCRIPT_WAIT)
                except TimeoutError:
                    pass  # speech was detected, so a slow caption must not lose the request
            self.pending = None
            if self.reject:
                # Remove the committed noise from upstream conversational context.
                if self.item_id:
                    await upstream.send_json({"type": "conversation.item.delete", "item_id": self.item_id})
                    self.item_id = None
                # The device already stopped its mic. Complete the turn silently,
                # also releasing a paused playback after a false interruption.
                rid = "local_" + uuid.uuid4().hex
                for status, name in (("in_progress", "created"), ("completed", "done")):
                    await echo.send_json({"type": "response." + name, "response": {
                        "id": rid, "status": status, "output": []}})
                return False
        return True
