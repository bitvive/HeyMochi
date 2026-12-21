"""Regression tests for the live display, using only local assets and loopback."""
import io
import sys
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "live/mochi_turn_display"))
import animation
import house


class VisitTests(unittest.TestCase):
    def test_patch_covers_old_and_new_positions_even_after_skipped_frames(self):
        base = Image.new("RGB",(304,288),"white")
        earlier = base.copy()
        earlier.paste("black",(16,80,48,112))
        later = base.copy()
        later.paste("black",(145,131,166,143))
        before, now = (73,42,earlier), (73,42,later)
        self.assertIsNone(house.picture(now,now))
        left,top,data = house.picture(now,before)
        self.assertEqual((left,top),(73+16,42+80))
        patch = Image.open(io.BytesIO(data))
        self.assertEqual(patch.size,(160,64))
        previous = Image.open(io.BytesIO(house.jpeg(earlier)))
        previous.paste(patch,(left-73,top-42))
        self.assertEqual(previous.tobytes(),Image.open(io.BytesIO(house.jpeg(later))).tobytes())
        for prior in (None,(41,42,earlier),(73,42,base.crop((0,0,20,20)))):
            self.assertEqual(house.picture(now,prior),(73,42,house.jpeg(later)))

    def test_missing_scene_still_notifies_guarded_return_once(self):
        view = house.House(SimpleNamespace(phase="idle", since=time.monotonic(), select=lambda phase: None))
        view.before_phase("listening")
        view.cue({"phase": "listening"})
        view.cue({"phase": "idle"})
        self.assertTrue(view.return_requested.is_set())
        self.assertEqual(view.finished_turn, view.resume["turn"])
        view.return_requested.clear()
        view.cue({"phase": "idle"})
        self.assertFalse(view.return_requested.is_set())

    def test_only_a_still_active_nap_outlives_the_normal_scene_timeout(self):
        now = time.time()
        for action, age, remaining, wake in [
            ("mittagsschlaf", 900, 600, True),
            ("mittagsschlaf", 900, -20, False),
            ("mittagsschlaf", 3800, 60, False),
            ("strecken", 900, 600, False),
            ("schlafen", 5, 0, True),
        ]:
            with self.subTest(action=action, age=age, remaining=remaining):
                view = house.House(SimpleNamespace(phase="idle", since=time.monotonic()))
                view.scene = dict(room="schlafzimmer", id=action, x=474, y=312,
                                  at=now-age, schlafBis=(now+remaining)*1000)
                view.before_phase("listening")
                self.assertEqual(bool(view.woken), wake)
                self.assertEqual(view.resume.get("room"), "schlafzimmer" if wake else None)


class FaceTests(unittest.TestCase):
    def test_ten_reply_poses_follow_energy_and_settle(self):
        previous = animation.sample("denken", .8)
        moods = ("warm", "frech", "muffelig", "staunen", "stolz", "sanft", "sachlich", "trotzig", "grummeln", "zuversicht")
        self.assertEqual({key[6:] for key in animation.TABLE["poses"] if key.startswith("reply_")}, set(moods))
        frames = set()
        for mood in moods:
            def at(t, energy=0):
                return animation.phase_pose("responding", t, previous, False, energy, mood)
            self.assertEqual(at(0), previous)
            self.assertGreater(at(.52, 1).stretch, at(.52).stretch)
            frames.add(animation.face(house.WEB / "assets/haus", at(.52)).tobytes())
            action = "reply_"+mood if mood in ("sanft", "sachlich") else "antworten"
            base = animation.sample(action, 2)
            calm = .62 if mood in ("sanft", "sachlich") else 1
            self.assertEqual(at(2), base._replace(
                stretch=base.stretch-calm*.015*base.syllable,
                puff=base.puff-.19*base.syllable, shine=min(1, base.shine)))
        self.assertEqual(len(frames), len(moods))

    def test_eye_motion_reuses_the_same_scaled_pixels(self):
        # Moving the gaze needs another composite, but no image resampling.
        folder = house.WEB / "assets/haus"
        pose = animation.sample("zuhoeren", 1)._replace(lids=1, eyeH=1, eyeW=1, asym=0)
        first = animation.face(folder, pose)
        original = Image.Image.resize
        sizes = []

        def observe(image, size, *args, **kwargs):
            sizes.append(size)
            return original(image, size, *args, **kwargs)

        with patch.object(Image.Image, "resize", observe):
            other = animation.face(folder, pose._replace(gazeX=8))
        self.assertNotEqual(first.tobytes(), other.tobytes())
        self.assertEqual(sizes, [], "unchanged eye size was resampled")

    def test_blink_does_not_accumulate_transparency(self):
        folder = house.WEB / "assets/haus"
        pose = animation.sample("denken", .5)._replace(lids=.14)
        expected = animation.face(folder, pose).tobytes()
        for _ in range(3):
            self.assertEqual(animation.face(folder, pose).tobytes(), expected)


if __name__ == "__main__":
    unittest.main()
