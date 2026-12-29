"""Offline geometry checks. No engine, gameplay simulation or saved worlds."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from n01_water_fit import dimensions, level_mm, millilitres


class WaterFit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fit = dimensions()

    def test_section_units_and_inverse(self):
        # Square cross section with a 10 cm side, floor 1 cm above origin.
        box = [(5,1),(5,11)]
        self.assertEqual(millilitres(box,11,10,4),1000)
        self.assertAlmostEqual(level_mm(box,300,10,4),40)
        for amount in [-1,1001]:
            with self.assertRaises(ValueError):
                level_mm(box,amount,10,4)

    def test_old_well_surface_and_low_pin(self):
        well = self.fit["well"]
        self.assertAlmostEqual(well["pail"]["levelMl"],1132.8,1)
        self.assertAlmostEqual(well["pail"]["brimMl"],1555.6,1)
        self.assertAlmostEqual(well["lowPinShortfallMm"],63.51,2)
        self.assertLess(well["crankZmm"][0],self.fit["uprightMinZmm"])
        self.assertGreater(well["crankZmm"][1],self.fit["uprightMinZmm"])

    def test_river_level_requires_closed_seams_and_correct_grip(self):
        pail = self.fit["river"]
        self.assertGreater(pail["topGapMm"],1)
        self.assertAlmostEqual(pail["levelMl"],18227.08,2)
        self.assertAlmostEqual(pail["brimMl"],22391.85,2)
        self.assertLess(pail["gripZmm"],self.fit["uprightMinZmm"])
        self.assertGreater(pail["levelMl"]/1000,self.fit["maxHookKg"])

    def test_river_to_tank_amount_only_if_defined(self):
        pail = self.fit["river"]
        if pail["nominalMl"] is None:
            self.skipTest("This prototype has no measured river-to-tank transfer")
        self.assertLess(pail["levelMl"],pail["nominalMl"])
        self.assertLess(pail["nominalMl"],pail["brimMl"])
        self.assertAlmostEqual(pail["nominalLevelMm"],302.32,2)

    def test_existing_enamel_profile(self):
        mug = self.fit["mug"]
        self.assertAlmostEqual(mug["levelMl"],452.47,2)
        self.assertAlmostEqual(mug["nominalLevelMm"],65.48,2)
        self.assertAlmostEqual(mug["halfNominalLevelMm"],38.18,2)
        self.assertLess(mug["nominalMl"],mug["brimMl"])

    def test_pen_uses_deep_buffer_not_shallow_channel(self):
        pen = self.fit["pen"]
        self.assertLess(pen["channelRimL"],pen["troughStartL"])
        self.assertEqual(pen["oldTub"]["fullL"],pen["troughL"])
        self.assertLess(pen["oldTub"]["fullZ"],pen["oldTub"]["rimZ"])


if __name__ == "__main__":
    unittest.main()
