"""Offline calibration checks. Run with python -B tests/ue-daily-space.py."""
import json
import math
from pathlib import Path
import struct
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "Unreal/Content/Python"))
import daily_space as space
from daily_stride import Stride, camera_step

BASELINE = ROOT / "docs/visual-baseline-e9fe625.json"
EXPORT = Path("E:/temp/Pineveil/ManorLight/Preview/Exports")
# build_estate.py maps Three (x, up, z) to UE (x, z, up) in centimetres.
CM = .8
DEPTH = 2320 / math.hypot(2320, 4500)
UP = 4500 / math.hypot(2320, 4500)
TABLE = (801, 437)
CUP = (819 * CM, (280 + 108 * UP) * CM / DEPTH, 108 * CM)
# Historical Table.glb, frame 84 at 30 Hz, and Seat.json at 2.8 seconds.
# These measurements also keep the check runnable without the local exports.
START = (864, 689.5944119785953, 0)
TRANSLATION = (-1.0449823141098022, 0, -1.2162952423095703)
BASE_CUP = (739.9991106547, 598.3970820682132, 86.39953235506972)


def recorded_pixel(capture, point):
    """Apply the recorded inverse camera transform and orthographic matrix."""
    transform, view = capture["transform"], capture["view"]
    width, height = capture["size"]
    x, y, z = point
    delta = [v / CM - transform[12+i] for i, v in enumerate((x, z, y))]
    local = [sum(transform[4*j+i]*delta[i] for i in range(3)) for j in range(3)]
    ndc = [view[12+i] + sum(view[4*j+i]*local[j] for j in range(3)) for i in range(2)]
    return (1+ndc[0])*width/2, (1-ndc[1])*height/2


def stage_pixel(eye, lens, size, point):
    # build_estate.camera looks towards -Y and down. Distance along that
    # optical axis does not affect the orthographic image.
    dx, dy, dz = (p-e for p, e in zip(point, eye))
    ratio = size[0]/lens
    return size[0]/2 + ratio*dx, size[1]/2 + ratio*(DEPTH*dy-UP*dz)


def transform(origin, yaw, local):
    angle = math.radians(yaw)
    x, y, z = local
    return (origin[0]+math.cos(angle)*x-math.sin(angle)*y,
            origin[1]+math.sin(angle)*x+math.cos(angle)*y, origin[2]+z)


def frame(time, phase="drink", heading=-1.49):
    return dict(x=TABLE[0], y=TABLE[1], heading=heading, phase=phase,
                time=time, holder=None, zone="hall")


def read_motion(path):
    """Only read the two needed GLB channels, without importing UE or Three."""
    with path.open("rb") as file:
        file.seek(12)
        size, kind = struct.unpack("<I4s", file.read(8))
        if kind != b"JSON":
            raise ValueError("Missing GLB JSON")
        model = json.loads(file.read(size))
        base = file.tell()+8
        clip = model["animations"][0]
        tracks = {}
        for channel in clip["channels"]:
            target = channel["target"]
            node = model["nodes"][target["node"]]["name"]
            if (node, target["path"]) not in (("Motion", "translation"), ("Body", "rotation")):
                continue
            sampler = clip["samplers"][channel["sampler"]]
            accessor = model["accessors"][sampler["output"]]
            view = model["bufferViews"][accessor["bufferView"]]
            fmt = "<3f" if node == "Motion" else "<4f"
            if accessor["componentType"] != 5126 or view.get("byteStride", struct.calcsize(fmt)) != struct.calcsize(fmt):
                raise ValueError("Unexpected track layout")
            file.seek(base + accessor.get("byteOffset", 0) + view.get("byteOffset", 0))
            tracks[node] = list(struct.iter_unpack(fmt, file.read(accessor["count"] * struct.calcsize(fmt))))
    return [(x*88, z*88, 90-math.degrees(2*math.atan2(q[1], q[3])))
            for (x, _, z), q in zip(tracks["Motion"], tracks["Body"])]


class DailySpace(unittest.TestCase):
    def test_recorded_camera(self):
        captures = json.loads(BASELINE.read_text(encoding="utf8"))["captures"]
        self.assertTrue({"daily", "wide", "hearth", "porch"} <= captures.keys())
        points = [CUP, (0, 0, 0), (640.8, 762.9184, 0), (1164, 1440, 145), (1340, 1700, -16.8)]
        worst = 0
        for capture in captures.values():
            self.assertEqual(capture["projection"], "OrthographicCamera")
            width, height = capture["size"]
            self.assertEqual((width, height), (space.WIDTH, space.HEIGHT))
            f = capture["frame"]
            cx, cy = (width/2-f["x"])/f["scale"], (height/2-f["y"])/f["scale"]
            eye, lens = space.camera_pose(cx, cy, f["scale"])
            for point in points:
                error = math.dist(stage_pixel(eye, lens, capture["size"], point),
                                  recorded_pixel(capture, point))
                worst = max(worst, error)
        print(f"Orthographic projection max error {worst:.3g} px")
        self.assertLess(worst, 1e-6)

    def test_pointer_round_trip(self):
        self.assertEqual(space.STAND, TABLE)
        for x, y, z in [(819, 280, 108), (1455, 823, 0), (1624, 988, -21)]:
            self.assertLess(math.dist((x, y), space.project(*space.position(x, y, z))), 1e-8)
        self.assertLess(math.dist(CUP, space.position(819, 280, 108)), 1e-8)
        self.assertEqual(space.elevation(1624, 988, "yard"), -21)
        for point in ((1020, 674), (1455, 823), (1624, 988)):
            self.assertEqual(space.to_stage(*point), point)
        worst = 0
        for x in range(TABLE[0]-168, TABLE[0]+169, 3):
            for y in range(TABLE[1]-168, TABLE[1]+169, 3):
                point = x, y
                worst = max(worst, math.dist(point, space.to_rules(*space.to_stage(*point))),
                            math.dist(point, space.to_stage(*space.to_rules(*point))))
        print(f"Table pointer round trip max error {worst:.3g} units")
        self.assertLess(worst, 1e-5)

    def test_shortest_yaw_and_baked_translation(self):
        # Halfway from +179 to -179 must face backwards, not forwards.
        _, origin, yaw = space.pose(frame(1/60, "walk", 0), [(10, 20, 179), (12, 24, -179)])
        self.assertAlmostEqual(math.cos(math.radians(yaw)), -1)
        target = space.position(*space.to_stage(*TABLE))
        self.assertLess(math.dist(transform(origin, yaw, (11, 22, 0)), target), 1e-6)

    def cup_error(self, time, motion, cup):
        _, origin, yaw = space.pose(frame(time), motion)
        local = [p-s for p, s in zip(cup, START)]
        return math.dist(transform(origin, yaw, local), CUP)

    def test_table_contact(self):
        tx, _, tz = TRANSLATION
        motion = [(tx*88, tz*88, math.degrees(2.640046044582764))]
        error = self.cup_error(2.8, motion, BASE_CUP)
        print(f"Table stand {space.to_stage(*TABLE)}, cup placement error {error:.5f} cm")
        self.assertLess(error, .1)

    @unittest.skipUnless((EXPORT/"Table.glb").is_file() and (EXPORT/"Seat.json").is_file(),
                         "Local UE preview export unavailable")
    def test_local_clip_and_ue_bone_samples(self):
        motion = read_motion(EXPORT/"Table.glb")
        self.assertEqual(len(motion), 271)
        samples = json.loads((EXPORT/"Seat.json").read_text(encoding="utf8"))
        errors = [self.cup_error(t, motion, cup) for t, cup, _ in samples if t in (2.8, 7.4, 8.8)]
        self.assertEqual(len(errors), 3)
        _, origin, yaw = space.pose(frame(5.35), motion)
        lifted, = [cup for t, cup, _ in samples if t == 5.35]
        self.assertGreater(origin[2]+lifted[2]-CUP[2], 40)
        angles = []
        for n in range(72, 247):
            _, _, yaw = space.pose(frame(n/30), motion)
            angles.append(abs(math.remainder(yaw+motion[n][2]-math.degrees(-1.49), 360)))
        print(f"UE bone samples max cup error {max(errors):.5f} cm, max facing error {max(angles):.5f} deg")
        self.assertLess(max(angles), .2)
        self.assertLess(max(errors), .1)


class Locomotion(unittest.TestCase):
    def test_planted_feet_advance_only_by_travel(self):
        sample = Stride(dict(first=6, loop=8, end=10.5, fps=30, distances=[0, 2, 5, 9, 13, 15]))
        def walk(cm, phase="walk", holder=None):
            return sample.sample(dict(phase=phase, travelCm=cm, holder=holder))
        self.assertIsNone(walk(0, "idle"))
        self.assertIsNone(walk(0))
        self.assertAlmostEqual(walk(2)*30, 7)
        self.assertAlmostEqual(walk(14)*30, 10.25)
        self.assertAlmostEqual(walk(14)*30, 10.25)
        self.assertAlmostEqual(walk(15)*30, 8)
        self.assertAlmostEqual(walk(37)*30, 8.5)
        self.assertIsNone(walk(37, "drink", "dad"))
        self.assertIsNone(walk(38, holder="dad"))
        self.assertIsNone(walk(0, "idle"))
        self.assertAlmostEqual(walk(1)*30, 6.5)

    def test_follow_never_cuts_to_target_after_stall(self):
        target = 480, 540
        p = camera_step((0, 0), target, 1)
        self.assertLess(p[0], target[0])
        for _ in range(150):
            p = camera_step(p, target, 1/60)
        self.assertEqual(p, target)

    def test_every_stop_fits_the_continuous_follow_lens(self):
        route = [(1010, 604), (1300, 715), (1470, 887), (1777, 715), (2234, 872),
                 (1940, 945), (1624, 988), (1300, 691), (1020, 674)]
        cx, cy = space.to_stage(*TABLE)
        viewport = space.STANDARD["viewport"]
        for x, y in route:
            eye, width = space.camera_pose(cx, cy-85, space.STANDARD["camera"]["daily"]["scale"])
            px, py = stage_pixel(eye, width, viewport, space.position(x, y))
            self.assertTrue(0 <= px < viewport[0] and 0 <= py < viewport[1], (x, y, px, py))
            cx, cy = space.to_stage(x, y)

    def test_idle_sync_skips_reposing_but_keeps_visibility_changes(self):
        from unittest.mock import Mock, patch
        import os
        with patch.dict(sys.modules, {"unreal": object()}), patch.dict(os.environ, {"UE_DAILY_ROOT": str(ROOT)}):
            import daily_control
        session = daily_control.Session.__new__(daily_control.Session)
        session.stride = Stride({})
        session.last_transform = session.cut = session.in_hand = None
        session.front, session.sill, session.father, session.cup = Mock(), Mock(), Mock(), Mock()
        session.motion = [(0, 0, 0)]
        session.frame = dict(frame(0, "idle"), actor="dad", travelCm=0)
        with patch.object(daily_control, "move_part") as apply_pose:
            self.assertTrue(session.sync())
            for _ in range(40):
                self.assertFalse(session.sync())
            self.assertEqual(apply_pose.call_count, 1)
            session.frame.update(heading=0.12)
            self.assertTrue(session.sync())
            session.frame.update(holder="dad", phase="drink", time=3.5)
            self.assertTrue(session.sync())
            session.cup.set_actor_hidden_in_game.assert_called_with(True)
            session.frame.update(zone="yard", phase="idle")
            self.assertTrue(session.sync())
            session.front.set_actor_hidden_in_game.assert_called_with(False)
            session.frame.update(holder=None)
            self.assertTrue(session.sync())
            session.cup.set_actor_hidden_in_game.assert_called_with(False)
            self.assertEqual(apply_pose.call_count, 5)


class SurfaceBindings(unittest.TestCase):
    def test_master_library_is_explicit_and_separate(self):
        from daily_masters import LIBRARY, verified_sets, jpeg_size
        from io import BytesIO
        self.assertEqual(LIBRARY, "/Game/Pineveil/Daily/Masters8K")
        for invalid in ([], ["Roof", "Roof"], ["Unknown"]):
            with self.assertRaises(ValueError):
                verified_sets(invalid)
        with self.assertRaises(FileNotFoundError):
            verified_sets(["Roof"], ROOT / "tests/not-a-master-folder")
        with self.assertRaises(ValueError):
            jpeg_size(BytesIO(b"invalid"))
        header = b"\xff\xd8\xff\xe0\x00\x04AB\xff\xc2\x00\x11\x08\x20\x00\x20\x00"
        self.assertEqual(jpeg_size(BytesIO(header)), (8192, 8192))

    def test_finish_slots_against_measured_scene(self):
        # Only the binding tables are read. The Unreal API is never called.
        from unittest.mock import patch
        with patch.dict(sys.modules, {"unreal": object()}):
            import daily_surfaces as surfaces
        measurements = json.loads((ROOT / "docs/visual-daily-ue.json").read_text(encoding="utf-8"))
        expected = measurements["materialBindings"]
        self.assertEqual(len(surfaces.TARGETS), expected["actors"])
        self.assertEqual(sum(map(len, surfaces.TARGETS.values())), expected["slots"])
        self.assertEqual({key for keys in surfaces.TARGETS.values() for key in keys}, set(surfaces.FINISHES))
        from daily_masters import LIBRARY
        from unittest.mock import Mock
        old = Mock()
        old.get_path_name.return_value = "/Game/Pineveil/Daily/Surfaces/M_Wood_301.M_Wood_301"
        self.assertTrue(surfaces._replaceable(old, object(), object(), 301, ["Wood"]))
        self.assertFalse(surfaces._replaceable(old, object(), object(), 301, []))
        self.assertFalse(surfaces._replaceable(old, object(), object(), 302, ["Wood"]))
        old.get_path_name.return_value = "/Game/Custom/M_Wood_301.M_Wood_301"
        self.assertFalse(surfaces._replaceable(old, object(), object(), 301, ["Wood"]))
        for key, (kind, tint, low, high) in surfaces.FINISHES.items():
            self.assertNotEqual(surfaces._material_path(key), surfaces._material_path(key, LIBRARY))
            self.assertEqual(surfaces.SCANS[kind][1], expected["materialIds"][f"PineFinish{key}"])
            self.assertTrue(0 <= low < high <= 1)
            self.assertEqual(len(tint), 3)


if __name__ == "__main__":
    unittest.main()
