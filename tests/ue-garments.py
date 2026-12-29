"""Small editor contract checks. Read only three contour rows from each cardigan."""
import json
import math
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

UNREAL = Path(__file__).resolve().parents[1] / "Unreal"
sys.path.insert(0, str(UNREAL / "Content/Python"))
from subject_catalog import CAST
from subject_sizing import PATTERNS, air_dry_until, check_fit, insulation_margin_clo, review_worn


def contours(path):
    # ue-cardigan-mesh.mjs writes four mirrored quarters, bodice before yoke and sleeve.
    with path.open("rb") as file:
        length = struct.unpack_from("<I", file.read(20), 12)[0]
        info = json.loads(file.read(length))
        index = info["meshes"][0]["primitives"][0]["attributes"]["POSITION"]
        pos = info["accessors"][index]
        view = info["bufferViews"][pos["bufferView"]]
        start = 28 + length + pos.get("byteOffset", 0) + view.get("byteOffset", 0)
        if (pos["count"], pos["componentType"], view.get("byteStride", 12)) != (36676, 5126, 12):
            raise ValueError("Recheck the panel layout")
        result = {}
        for name, j in [("underarm", 74), ("waist", 32), ("hem", 0)]:
            total, edges = 0, []
            for panel in range(4):
                file.seek(start + 12 * (panel * (pos["count"] // 4) + j * 49))
                row = list(struct.iter_unpack("<fff", file.read(49 * 12)))
                total += sum(math.dist(a, b) for a, b in zip(row, row[1:])) * 100
                edges.append((row[0], row[-1]))
            for a, b, end in [(0, 2, 0), (1, 3, 0), (0, 1, 1), (2, 3, 1)]:
                if math.dist(edges[a][end], edges[b][end]) > 1e-5:
                    raise ValueError("Unclosed panel at " + name)
            result[name] = round(total, 2)
        return result, info["materials"][0]["extras"]["body"]


class Garments(unittest.TestCase):
    def setUp(self):
        self.coat = dict(pattern="rib_cardigan", size="114")
        self.body = CAST["father"]["body"]

    def test_two_recorded_cuts_have_their_own_closed_contours(self):
        for role in ("father", "mother"):
            source = CAST[role]["outerwear_source"]
            pattern, size = check_fit(CAST[role]["body"], [source])[(2, "outerwear")]
            self.assertIs(pattern, PATTERNS[self.coat["pattern"]])
            measured, body = contours(UNREAL / "WardrobeSources" / source["file"])
            self.assertEqual(body, CAST[role]["body_dna_sha256"])
            self.assertEqual(size["surface_cm"], measured)
            for section, girth in [("underarm", "Chest"), ("waist", "Waist"), ("hem", "Hip")]:
                self.assertLess(size["fit_cm"][girth][1], measured[section])
            self.assertEqual(size["status"], "fitting_only")
            self.assertFalse(size["bindings"])

    def test_no_automatic_resize_or_uniform_body_scale(self):
        for role in ("father", "ranger"):
            check_fit(CAST[role]["body"], [self.coat])
        for body, reason in [(CAST["mother"]["body"], "Height"), (CAST["keeper"]["body"], "Chest"),
                             (self.body | {"Chest": 109}, "Chest"), (self.body | {"Across Shoulder": 44}, "Shoulder")]:
            with self.assertRaisesRegex(ValueError, reason):
                check_fit(body, [self.coat])
        with self.assertRaisesRegex(ValueError, "fixed size"):
            check_fit(self.body, [self.coat | {"size": "130"}])
        check_fit(self.body | {"Chest": 108}, [self.coat])
        self.assertEqual(self.coat["size"], "114")

    def test_coverage_and_layer_order(self):
        # Synthetic inner layer, never passed to UE or registered as an asset.
        material = dict(PATTERNS["rib_cardigan"]["material"], thickness_mm=1)
        inner = dict(category="shirt", layer=1, coverage=["Chest"], material=material,
                     sizes={"A": {"fit_cm": {"Chest": [90, 109]}}})
        shirt = dict(pattern="undershirt", size="A")
        with patch.dict(PATTERNS, undershirt=inner):
            check_fit(self.body, [self.coat, shirt])
            inner["material"]["thickness_mm"] = 5
            for order in [[shirt, self.coat], [self.coat, shirt]]:
                with self.assertRaisesRegex(ValueError, "Chest"):
                    check_fit(self.body, order)
            inner["coverage"] = ["Forearm"]
            check_fit(self.body, [self.coat, shirt])
            check_fit(self.body, [self.coat])

    def test_two_items_after_transfer_and_json_round_trip(self):
        damp = dict(self.coat, id="a", surface=.5, lining=.25, durability=.7)
        dry = dict(self.coat, id="b", surface=0, lining=0, durability=1)
        snapshot = json.dumps([damp, dry])
        before = review_worn(self.body, [damp])
        first, second = json.loads(snapshot)
        self.assertEqual(review_worn(CAST["ranger"]["body"], [first]), before)
        self.assertEqual(before["a"]["mass_g"], 612)
        self.assertEqual(before["a"]["durability"], .7)
        self.assertEqual(review_worn(self.body, [second])["b"]["mass_g"], 540)
        self.assertEqual(json.dumps([damp, dry]), snapshot)
        self.assertEqual(review_worn(self.body, []), {})
        for bad in [[first, first], [first, second], [dict(damp, surface=1.1)],
                    [dict(damp, lining=float("nan"))], [dict(dry, durability=-.1)]]:
            with self.assertRaises(ValueError):
                review_worn(self.body, bad)


class Exposure(unittest.TestCase):
    def setUp(self):
        self.wet = dict(id="sample", pattern="rib_cardigan", size="114", durability=.87,
                        surface=1, lining=1, condition_minute=100)

    def test_airflow_area_and_material(self):
        dry = lambda **env: air_dry_until(self.wet, 150, .5, **env)
        reference = dry()
        breeze = dry(wind_m_s=4)
        folded = dry(wind_m_s=4, surface_exposed=.25, lining_exposed=.05)
        self.assertEqual(reference["surface"], .25)
        self.assertEqual(breeze["surface"], .0625)
        self.assertEqual(folded["surface"], .5)
        self.assertGreater(folded["lining"], reference["lining"])
        self.assertLess(dry(temperature_c=26)["surface"], reference["surface"])
        self.assertLess(reference["surface"], air_dry_until(self.wet, 150, .75)["surface"])
        with patch.dict(PATTERNS["rib_cardigan"]["material"],
                        air_dry_half_life_min_at_50pct_rh=dict(surface=50, lining=100)):
            self.assertEqual(dry()["surface"], .5)
            self.assertEqual(dry()["lining"], reference["lining"])

    def test_contact_then_release(self):
        worn = air_dry_until(self.wet, 125, .5, surface_exposed=.8, lining_exposed=0)
        self.assertTrue(0 < worn["surface"] < worn["lining"] == 1)
        self.assertEqual(air_dry_until(worn, 125, .1, wind_m_s=4), worn)
        opened = air_dry_until(json.loads(json.dumps(worn)), 175, .5, wind_m_s=4)
        self.assertAlmostEqual(opened["lining"], .5)
        self.assertAlmostEqual(opened["surface"], worn["surface"] / 16)
        self.assertEqual(opened, dict(self.wet, surface=opened["surface"], lining=.5, condition_minute=175))
        self.assertEqual(air_dry_until(self.wet, 175, 1, wind_m_s=4), dict(self.wet, condition_minute=175))
        self.assertEqual(self.wet["surface"], 1)

    def test_invalid_local_conditions(self):
        for args in (dict(temperature_c=math.nan), dict(wind_m_s=-1), dict(lining_exposed=1.1),
                     dict(surface_exposed=-.1), dict(wind_m_s=math.inf)):
            with self.assertRaises(ValueError):
                air_dry_until(self.wet, 125, .5, **args)


class Conditions(unittest.TestCase):
    def setUp(self):
        self.body = CAST["father"]["body"]
        self.dry = dict(id="lot-2", pattern="rib_cardigan", size="114", durability=.87,
                        surface=0, lining=0, condition_minute=1430)
        self.damp = dict(self.dry, id="lot-1", surface=.5, lining=.25)

    def test_same_air_body_and_size_only_moisture_changes(self):
        # Test fixture assumes an additional .32 clo needed at 18 C, with
        # activity and other layers fixed. No claim of measured comfort.
        def margin(item):
            return insulation_margin_clo(review_worn(self.body, [item]), .32)
        self.assertAlmostEqual(margin(self.dry), .03)
        self.assertAlmostEqual(margin(self.damp), -.0225)
        self.assertEqual(margin(dict(self.damp, id=self.dry["id"])), margin(self.damp))
        self.assertLess(margin(dict(self.damp, surface=1, lining=1)), margin(self.damp))
        aired = air_dry_until(self.damp, 1530, .5)
        self.assertLess(margin(self.damp), margin(aired))
        self.assertLess(margin(aired), margin(self.dry))

    def test_detach_dry_across_midnight_transfer_and_repeat_restore(self):
        # Only item records, no game slot, actor, mesh or computed values.
        with tempfile.TemporaryFile(mode="w+", encoding="utf8") as file:
            def round_trip(items):
                file.seek(0)
                file.truncate()
                json.dump(items, file, allow_nan=False)
                file.seek(0)
                return {row["id"]: row for row in json.load(file)}
            self.assertAlmostEqual(insulation_margin_clo(review_worn(self.body, []), .32), -.32)
            used = dict(self.damp, durability=.61)
            rack = air_dry_until(used, 1455, .5)
            saved = round_trip([self.dry, rack])
            restored = saved[self.damp["id"]]
            self.assertAlmostEqual(restored["surface"], .25)
            self.assertEqual(air_dry_until(restored, 1455, .5), restored)
            with self.assertRaisesRegex(ValueError, "Height"):
                review_worn(CAST["mother"]["body"], [restored])
            self.assertEqual(restored, rack)
            later = air_dry_until(restored, 1530, .5)
            replay = round_trip([later, saved[self.dry["id"]]])
        self.assertEqual(replay[self.dry["id"]], self.dry)
        moved = replay[self.damp["id"]]
        self.assertEqual(set(moved), set(self.damp))
        self.assertEqual(moved["durability"], used["durability"])
        uninterrupted = air_dry_until(used, 1530, .5)
        for key in ("surface", "lining"):
            self.assertAlmostEqual(moved[key], uninterrupted[key])
        worn = review_worn(CAST["ranger"]["body"], [moved])
        self.assertAlmostEqual(worn[moved["id"]]["mass_g"], 565.5)
        self.assertEqual(self.damp["condition_minute"], 1430)

    def test_drying_uses_exposure_and_rejects_invalid_intervals(self):
        humid = air_dry_until(self.damp, 1530, .9)
        dry = air_dry_until(self.damp, 1530, .2)
        self.assertGreater(humid["lining"], dry["lining"])
        self.assertEqual(air_dry_until(self.damp, 1530, 1)["surface"], self.damp["surface"])
        for now, humidity in [(1429, .5), (1530, -1), (float("inf"), 0), (1440, float("nan"))]:
            with self.assertRaises(ValueError):
                air_dry_until(self.damp, now, humidity)


if __name__ == "__main__":
    unittest.main()
