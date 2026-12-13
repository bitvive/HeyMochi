"""Regression tests for the live display, using only local assets and loopback."""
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
