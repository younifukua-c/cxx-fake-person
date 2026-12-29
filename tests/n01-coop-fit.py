"""N01 dimensional counterexamples only. No models, player, runtime or map."""
from math import ceil, dist, prod
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from n01_coop_fit import dimensions, local, straddles
from n01_yard import trial_reach


class OriginalFittings(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fit = dimensions()

    def check_contact(self, sample):
        point = sample["point"]
        stand = (*sample["feet"], 0)
        with self.assertRaisesRegex(ValueError, "Beyond standing reach"):
            trial_reach(stand, point)
        # Check both sides of the integer-mm boundary against the project's
        # own authoring function, not just the arithmetic used by our report.
        edge = ceil(sample["minZ"])
        trial_reach(stand, (*point[:2],edge))
        with self.assertRaisesRegex(ValueError, "Beyond standing reach"):
            trial_reach(stand, (*point[:2],edge-1))
        self.assertAlmostEqual(sample["lift"],sample["minZ"]-point[2])

    def test_closed_latch_bottom_pivot_and_two_sides(self):
        gate = self.fit["gate"]
        first,second = gate["sampleFaces"]
        for sample,offset in ((first,-58),(second,58)):
            self.check_contact(sample)
            self.assertEqual(local(sample["point"], [0,0,0], [-11.2,120.8,61.6]),[offset,20,24])
            clearance = dist(sample["feet"],gate["hinge"][:2])-gate["latchSweepRadius"]
            self.assertGreater(clearance,self.fit["agentRadius"])
        self.assertEqual(gate["closedTop"],664)
        self.assertLess(gate["closedTop"],self.fit["rig"]["shoulder"]-self.fit["rig"]["limit"])

    def test_grip_is_not_the_surface_and_open_handle_drops(self):
        tap = self.fit["tap"]
        closed,opened = tap["samples"]
        for sample in tap["samples"]:
            self.check_contact(sample)
            self.assertEqual(dist(sample["grip"],sample["point"]),tap["diameter"]/2)
            self.assertAlmostEqual(dist(sample["grip"],tap["pivot"]),128)
        self.assertEqual(opened["degrees"],82.8)
        self.assertGreater(opened["lift"],closed["lift"])
        self.assertEqual(local(closed["point"],[224.8,4,80],[0,8.8,-2.4]),[24,40,24])

    def test_spare_directly_behind_latch_loses_one_face(self):
        gate = self.fit["gate"]
        x,y,z = gate["closedCentre"]
        # Relative vectors only. These are not bird placements.
        self.assertFalse(straddles(gate,[x,y-580,z-400]))
        self.assertFalse(straddles(gate,[x+200,y-580,z-400]))
        for sign in (-1,1):
            self.assertTrue(straddles(gate,[x+sign*201,y-580,z-400]))

    def test_throw_destination_cannot_become_manual_hopper(self):
        landing = self.fit["grainLanding"]
        self.assertEqual(dist(landing["feet"],landing["point"][:2]),992)
        self.assertIsNone(landing["minZ"])
        self.assertIsNone(landing["lift"])

    def test_first_shell_not_basket_centre(self):
        nest = self.fit["nest"]
        self.check_contact(nest["shellCentre"])
        self.assertEqual(nest["shellCentre"]["point"],[-1760,1328,552])
        self.assertLess(nest["topBound"],self.fit["rig"]["shoulder"]-self.fit["rig"]["limit"])

    def test_shallow_channel_cannot_hold_even_initial_water(self):
        stock = self.fit["stores"]
        tub = stock["oldTub"]
        self.assertAlmostEqual(prod(stock["channelInside"])/1e6,stock["channelRimL"])
        self.assertLess(stock["channelLevelL"],stock["channelRimL"])
        self.assertLess(stock["channelRimL"],stock["troughStartL"])
        self.assertLess(stock["troughStartL"],stock["troughL"])
        self.assertEqual(tub["fullL"],stock["troughL"])
        self.assertAlmostEqual(prod(tub["inside"])*(tub["fullZ"]-tub["floorZ"])/1e6,stock["troughL"])
        self.assertLess(tub["fullZ"],tub["rimZ"])
        self.assertLess(stock["tankL"],stock["tankOuterBoxL"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
