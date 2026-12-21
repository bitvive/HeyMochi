"""Regression tests for the Echo 24 kHz voice path, with no microphone."""
from array import array
import math
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "live/mochi_realtime"))
from speech_level import SpeechLevel, LiveLevel


def tone(rms, ms):
    return array("h", (round(rms * math.sqrt(2) * math.sin(math.tau * 190 * i / 24000))
                       for i in range(ms * 24))).tobytes()


def level(data):
    a = array("h", data)
    return 10 * math.log10(max(1, math.sumprod(a, a) / len(a)))


class LevelTests(unittest.TestCase):
    def test_repeated_level_changes_within_one_answer(self):
        processor = SpeechLevel()
        levels = [level(processor.process(tone(x, 200))) for x in (4500, 700) * 4]
        self.assertLess(max(levels) - min(levels), 4)

    def test_live_quiet_words_between_loud_words(self):
        processor = LiveLevel()
        levels = [level(processor.process(tone(x, 100))) for x in (4800, 620) * 5]
        self.assertLess(max(levels) - min(levels), 2)

    def test_live_syllable_shape_and_pauses(self):
        processor = LiveLevel()
        low, high = tone(750, 50), tone(3000, 50)
        out = processor.process(low + high)
        self.assertAlmostEqual(level(out[len(low):]) - level(out[:len(low)]),
                               level(high) - level(low), delta=.1)
        self.assertEqual(processor.process(bytes(4800)), bytes(4800))
        self.assertEqual(processor.process(tone(90, 100)), tone(90, 100))
        self.assertEqual(processor.process(b""), b"")
        self.assertEqual(processor.energy, 0)
        self.assertEqual(len(processor.process(tone(1200, 135))), 6480)

    def test_live_peak_and_sign(self):
        processor = LiveLevel()
        processor.process(tone(600, 100))
        block = array("h", [32767, -32768] * 1200)
        out = array("h", processor.process(block.tobytes()))
        self.assertTrue(all(x * y > 0 and abs(y) <= 17700 for x, y in zip(block, out)))

    def test_speech_after_accent(self):
        processor = SpeechLevel()
        processor.process(tone(7500, 100))
        quiet = tone(1200, 100)
        following = level(processor.process(quiet))
        self.assertGreaterEqual(following, level(quiet) - .5)
        self.assertLess(level(processor.process(quiet)) - following, 2.5)

    def test_equalizes_sustained_speech(self):
        processor = SpeechLevel()
        values = [level(processor.process(tone(x, 500))) for x in (1800, 5400, 1800)]
        self.assertLess(max(values) - min(values), 5.0)

    def test_pauses_and_noise(self):
        processor = SpeechLevel()
        self.assertEqual(processor.process(tone(60, 300)), tone(60, 300))
        processor.process(tone(1200, 500))
        self.assertEqual(processor.process(bytes(24000)), bytes(24000))
        self.assertEqual(processor.process(tone(60, 300)), tone(60, 300))

    def test_peak_after_soft_speech(self):
        processor = SpeechLevel()
        processor.process(tone(900, 500))
        for value in (32767, -32768):
            out = array("h", processor.process(array("h", [value]*137).tobytes()))
            self.assertTrue(all(0 < abs(x) < 32767 and x*value>0 for x in out))

    def test_packet_boundaries(self):
        src = b''.join(tone(x, 400) for x in (950, 7200, 1500, 2500))
        whole = SpeechLevel().process(src)
        for size in (1920, 4800, 7322):
            p = SpeechLevel()
            audio = b''.join(p.process(src[i:i+size]) for i in range(0,len(src),size))
            self.assertEqual(len(audio), len(src))
            self.assertLess(abs(level(whole)-level(audio)), .1)


if __name__ == '__main__':
    unittest.main()
