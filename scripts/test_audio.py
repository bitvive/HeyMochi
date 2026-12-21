"""Signal-path regressions using generated PCM. No microphone or service required."""
import base64
from contextlib import closing
import json
import math
from pathlib import Path
import struct
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from aiohttp import WSMsgType

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "live/mochi_realtime"))
import listening
import motion
import server
import speech_level


class AudioTests(unittest.TestCase):
    def test_quiet_audio_has_no_per_sample_gain_work(self):
        level = speech_level.SpeechLevel()
        pcm = struct.pack("<hh", 100, -100) * 241
        with patch.object(speech_level, "round", wraps=round, create=True) as rounding:
            self.assertEqual(level.process(pcm), pcm)
        self.assertEqual(level.energy, .025)
        self.assertEqual(rounding.call_count, 0, "unity gain should pass through unchanged")

    def test_loud_to_soft_transition_and_partial_window(self):
        level = speech_level.SpeechLevel()
        loud = struct.pack("<h", -32768) * 240
        out = struct.unpack("<240h", level.process(loud))
        self.assertEqual(level.energy, 1)
        self.assertGreater(out[-1], out[0])
        self.assertTrue(.4 < level.gain < 1)
        self.assertLess(max(map(abs, out)), 32000)
        soft = struct.pack("<h", 1200) * 37
        tail = struct.unpack("<37h", level.process(soft))
        self.assertLess(tail[0], tail[-1])
        self.assertLess(tail[-1], 1200)
        self.assertEqual(level.process(b""), b"")
        self.assertEqual(level.energy, 0)

    def test_cue_at_either_edge_preserves_separate_speech(self):
        width = len(listening.LAGS)
        gap = [0.] * (4 * width)
        for ref in listening.CUES:
            frames = len(ref) // width
            self.assertEqual(listening.speech_frames(ref + gap, [0, frames-1, frames+3]), 1)
            self.assertEqual(listening.speech_frames(gap + ref, [0, 4, frames+3]), 1)
            self.assertEqual(listening.speech_frames(ref, [0, frames-1]), 0)

    def test_distributed_signal_is_not_a_single_chime(self):
        features = [1.] * (1250 * len(listening.LAGS))
        self.assertEqual(listening.speech_frames(features, range(1250)), 1250)


class PhaseTests(unittest.IsolatedAsyncioTestCase):
    async def test_filtered_fragment_ends_processing_without_waiting_for_audio(self):
        listener = listening.Listener()
        listener.configure({"audio": {"input": {
            "format": {"type": "audio/pcm", "rate": 24000},
            "turn_detection": None, "transcription": {"model": "gpt-4o-mini-transcribe"}}}})
        pcm = bytes(4800) + struct.pack("<6000h", *(
            int(1800 * math.sin(math.tau * 180 * i / 24000)) for i in range(6000))) + bytes(9600)
        echo, upstream = AsyncMock(), AsyncMock()
        with (tempfile.TemporaryDirectory() as work, patch.object(motion, "SHARED", Path(work)),
              closing(motion.VoiceMotion()) as actor):
            async def forward(*events):
                echo.__aiter__.return_value = [
                    SimpleNamespace(type=WSMsgType.TEXT, data=json.dumps(event)) for event in events]
                await server.forward(echo, upstream, from_echo=True, motion=actor, listener=listener)

            await forward({"type":"input_audio_buffer.append", "audio":base64.b64encode(pcm).decode()},
                          {"type":"input_audio_buffer.commit"})
            self.assertEqual(actor.phase, "processing")
            listener.observe({"type":"input_audio_buffer.committed", "item_id":"a"})
            self.assertFalse(listener.observe({
                "type":"conversation.item.input_audio_transcription.completed",
                "item_id":"a", "transcript":"Ob."}))
            await forward({"type":"response.create"})
            self.assertEqual(actor.phase, "listening")


if __name__ == "__main__":
    unittest.main()
