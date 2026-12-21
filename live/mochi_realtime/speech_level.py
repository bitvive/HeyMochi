"""Level 24 kHz mono PCM16 speech without buffering the incoming stream."""
from array import array
import math
import sys


class SpeechLevel:
    def __init__(self):
        self.gain = 1.0
        self.offset = 0
        self.energy = 0.0

    def process(self, pcm):
        samples = array("h", pcm)
        if sys.byteorder != "little":
            samples.byteswap()
        peak_rms = 0.0
        start = 0
        while start < len(samples):
            window = samples[start:start + 240 - self.offset]
            self.offset = (self.offset + len(window)) % 240
            rms = math.sqrt(math.sumprod(window, window) / len(window))
            peak_rms = max(peak_rms, rms)
            # Compress voiced dynamics around -21 dBFS. Fade out the boost
            # below -35 dBFS rather than raising breaths and room noise.
            target = max(.40, min(3.8, (2900 / max(1, rms)) ** .88))
            if rms < 560:
                target = 1 + (target - 1) * max(0, (rms - 180) / 380)
            # Release attenuation promptly after an accent. Bring up soft
            # speech more slowly, so single quiet consonants do not surge.
            duration = len(window) / 24000
            tau = .004 if target < self.gain else .035
            end = self.gain + (target - self.gain) * -math.expm1(-duration / tau)
            if abs(end - 1) < .0001:
                end = 1.0
            if rms and (self.gain != 1.0 or end != 1.0):
                ramp = min(72, len(window)) if end < self.gain else len(window)
                step = (end - self.gain) / ramp
                for i, x in enumerate(window, 1):
                    y = x * (self.gain + step*i if i < ramp else end)
                    # A sudden peak can arrive while a quiet word is boosted.
                    # The soft knee approaches +/-32000 without wrapping.
                    if y > 26000:
                        y = 32000 - 36000000 / (y - 20000)
                    elif y < -26000:
                        y = -32000 - 36000000 / (y + 20000)
                    samples[start+i-1] = round(y)
            self.gain = end
            start += len(window)
        if sys.byteorder != "little":
            samples.byteswap()
        self.energy = min(1.0, peak_rms / 4000)
        return samples.tobytes()


class LiveLevel:
    """Level each 100 ms Juni packet as a unit, preserving syllable contours."""
    def __init__(self):
        self.gain = None
        self.energy = 0.0

    def process(self, pcm):
        samples = array("h", pcm)
        if sys.byteorder != "little":
            samples.byteswap()
        self.energy = 0.0
        for start in range(0, len(samples), 2400):
            block = samples[start:start + 2400]
            rms = math.sqrt(math.sumprod(block, block) / len(block))
            self.energy = max(self.energy, min(1.0, rms / 3000))
            if rms <= 160:
                self.gain = None
                continue
            gain = min(5.5, max(.25, (2850 / rms) ** .98))
            if rms < 480:
                gain = 1 + (gain - 1) * (rms - 160) / 320
            previous = gain if self.gain is None else self.gain
            # Smooth each boundary. Never carry a large boost onto a loud onset.
            ramp = min(len(block), 24 if gain < previous else 240)
            for i, x in enumerate(block):
                k = gain if i >= ramp else previous + (gain - previous) * (i+1) / ramp
                y = x*k
                if abs(y) > 12500:
                    extra = abs(y)-12500
                    y = math.copysign(12500 + 5200*extra/(5200+extra), y)
                samples[start+i] = round(y)
            self.gain = gain
        if sys.byteorder != "little":
            samples.byteswap()
        return samples.tobytes()
