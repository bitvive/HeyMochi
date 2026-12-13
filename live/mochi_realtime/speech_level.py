"""Gently reduce differences in speech level without raising the noise floor."""
from array import array
import math
import sys


class SpeechLevel:
    def __init__(self):
        self.gain = 1.0
        self.energy = 0.0

    def process(self, pcm):
        samples = array("h", pcm)
        if sys.byteorder != "little":
            samples.byteswap()
        peak_rms = 0.0
        for start in range(0, len(samples), 240):
            window = samples[start:start + 240]
            rms = math.sqrt(math.sumprod(window, window) / len(window))
            peak_rms = max(peak_rms, rms)
            # Feather louder vowels, keep soft speech and pauses at their original level.
            desired = max(0.55, min(1.0, (3600 / max(1, rms)) ** 0.6))
            duration = len(window) / 24000
            tau = 0.025 if desired < self.gain else 0.18
            end = self.gain + (desired - self.gain) * -math.expm1(-duration / tau)
            # Silence still advances the release envelope. Neither silence
            # nor unity gain requires rewriting individual PCM samples.
            if rms and (self.gain != 1.0 or end != 1.0):
                step = (end - self.gain) / len(window)
                for i, x in enumerate(window, 1):
                    samples[start+i-1] = round(x * (self.gain + step*i))
            self.gain = end
        if sys.byteorder != "little":
            samples.byteswap()
        self.energy = min(1.0, peak_rms / 4000)
        return samples.tobytes()
