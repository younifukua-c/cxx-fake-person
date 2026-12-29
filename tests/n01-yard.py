"""Small authoring checks. No UE, physics, compiled C++ or save-file I/O."""
import json
from pathlib import Path
import re
import sys
import unittest

UE = Path(__file__).resolve().parents[1]/"Unreal"
PY = UE/"Content/Python"
NATIVE = UE/"Source/Pineveil"
sys.path.insert(0,str(PY))
from n01_yard import SITE, hardscape, placement, site, surfaces, survey, trial_reach, aisle, soil_finishes


def read(path):
    return path.read_text(encoding="utf8")


PLAN = json.loads(read(PY/"homestead_n01.json"))
FIT = json.loads(read(PY/"n01_interiors.json"))


class YardSchedule(unittest.TestCase):
    def test_soil_faces_cover_the_real_slab_once(self):
        expanded = dict(PLAN,shell=[PLAN["shell"][0]+900,*PLAN["shell"][1:]])
        for layout in (PLAN,expanded):
            left,top,right,bottom,soil = surfaces(layout)["garden"]
            tiles = list(soil_finishes(layout))
            self.assertEqual(len(tiles),len({face[0] for face in tiles}))
            self.assertEqual(len(list(hardscape(layout))),7)
            rects = []
            for key,role,(x,y,z),(w,d,h),slot in tiles:
                self.assertEqual((role,z+h/2,slot),("SoilFinish",soil,0))
                a,b,c,e = x-w/2,y-d/2,x+w/2,y+d/2
                self.assertTrue(left<=a<c<=right and top<=b<e<=bottom)
                self.assertFalse(any(u<c and a<r and v<e and b<s for u,v,r,s in rects),key)
                rects.append((a,b,c,e))
            self.assertEqual(sum((c-a)*(e-b) for a,b,c,e in rects),(right-left)*(bottom-top))
            for x,y in [(left,top),(left+4000,top+4000),(right-1,bottom-1),survey(PLAN,FIT)[-1][1:3]]:
                self.assertEqual(sum(a<=x<c and b<=y<e for a,b,c,e in rects),1)
        self.assertEqual(len(list(soil_finishes(PLAN))),63)
        with self.assertRaises(ValueError):
            list(soil_finishes(PLAN,4001))

    def test_old_surfaces_and_open_approach(self):
        self.assertEqual(len(list(hardscape(PLAN))),7)
        box = surfaces(PLAN)
        self.assertEqual(box["garden"],(-7200,-7200,25600,18700,-450))
        self.assertEqual(box["porch1"],(10900,13900,13100,14200,-310))
        self.assertEqual(box["stoop1"],(5940,-2000,7420,-1700,-310))
        ini = read(UE/"Config/DefaultEngine.ini")
        cfg = re.search(r'AgentRadius=([\d.]+),AgentHeight=([\d.]+),AgentStepHeight=([\d.]+)',ini)
        radius,height,step = [float(v)*10 for v in cfg.groups()]
        door = next(row for row in PLAN["doors"] if row[0]==SITE["exit"])
        self.assertGreater(door[3],2*radius)
        self.assertGreater(PLAN["heights"]["door"],height)
        path = survey(PLAN,FIT)
        self.assertEqual(path[0][1:3],tuple(FIT["trips"][2][-1]))
        self.assertEqual(path[-1],("garden",6640,-2600,-450))
        for route in (path,path[::-1]):
            for a,b in zip(route,route[1:]):
                self.assertLessEqual(abs(b[3]-a[3]),step)
                if b[0]!="floor":
                    left,north,right,south,z = box[b[0]]
                    self.assertTrue(left+radius<b[1]<right-radius)
                    self.assertTrue(north<b[2]<south and b[3]==z)
        changed = dict(PLAN,steps={**PLAN["steps"],"stoop":[7020,7420]})
        with self.assertRaises(ValueError):
            survey(changed,FIT)

    def test_fit_uses_bounds_not_actor_origin(self):
        (x,y,u,v),z,cross = site(PLAN)
        self.assertEqual((x,y,u,v),(19600,-6700,24400,-1400))
        self.assertEqual(x-PLAN["shell"][0],SITE["serviceLane"])
        path = aisle(PLAN,(u+400,y+2000,z))
        self.assertEqual(path[0][2],cross)
        self.assertTrue(path[0][1]<x and path[1][2]>v and path[2][1]>u)
        # Existing 590-unit bedding width, roof to nest lip, 8 mm per unit.
        self.assertEqual(placement(PLAN,(0,0,0),(590*8,(294+166+22)*8,2500)),
                         (x,v-3856,z))
        for dx,dy,dz in ((0,0,0),(-3620,4532,140)):
            move = placement(PLAN,(dx,dy,dz),(dx+4400,dy+3300,dz+2400))
            self.assertEqual((move[0]+dx,move[1]+dy,move[2]+dz),(x,v-3300,z))
        with self.assertRaises(ValueError):
            placement(PLAN,(0,0,0),(u-x,v-y+1,2400))
        with self.assertRaises(ValueError):
            placement(PLAN,(0,0,0),(0,3000,2400))

    def test_reject_original_low_nest_even_with_zero_horizontal_gap(self):
        # nestSite.base + shell centre, 8 mm per authoring unit.
        with self.assertRaises(ValueError):
            trial_reach((0,0,0),(0,0,(57+12)*8))
        ok = trial_reach((0,0,-450),(320,0,650))
        self.assertLess(ok["required"],ok["limit"])
        with self.assertRaises(ValueError):
            trial_reach((0,0,-450),(920,0,650))

    def test_same_station_and_return_probe_are_wired(self):
        level,check,pen = (read(PY/f"n01_{name}.py") for name in ("level","check","coop"))
        self.assertLess(level.index("coop = install()"),level.index("api.save_map("))
        self.assertIn("check_yard(by_id,pawn,ray,spawn)",check)
        self.assertIn("sweep(walk[::-1])",pen)
        self.assertIn('detail[10].get_name()!=mount["component"]',pen)
        self.assertIn('spawn(kind,SITE["station"],"Coop"',pen)
        self.assertNotIn("BasicShapes",pen)
        ctrl = read(NATIVE/"ManorSurvey.cpp")
        self.assertIn('A->ActorHasTag(TEXT("Role.Soil"))',ctrl)
        self.assertIn("FManorNavigation::BindFloor(GetWorld(),Floor)",ctrl)
        self.assertIn('Coop=A;',ctrl)
        self.assertIn('Pen.Bind(*Coop)',ctrl)
        self.assertNotIn(SITE["station"],ctrl)

    def test_stock_is_restored_once_from_the_same_clock_source(self):
        save = read(NATIVE/"ManorSurveyCheckpoint.cpp")
        ecology = read(NATIVE/"ManorEcologySave.cpp")
        use = read(NATIVE/"ManorPen.h")
        self.assertIn("Record->PenId!=Pen.Id",save)
        self.assertIn("Record->RackEggs=Pen.Stock.Eggs",save)
        self.assertEqual(save.count("Pen.Stock=Stored;"),1)
        self.assertNotRegex(save,r"TakeEgg|Stock\.Eggs\s*\+=|Pen\.Hold\(")
        self.assertIn("Next.EggTaken=int(V[Egg])",ecology)
        self.assertIn("V[Through]!=double(Next.Through)",ecology)
        self.assertIn("double(Yard.EggTaken)",ecology)
        self.assertIn("Y.Through==(S.Day-1)*1440LL+int(S.Minute)",use)
        self.assertLess(use.index("!Y.TakeEgg(Seed)"),use.index("++Stock.Eggs"))
        self.assertIn("EggTaken!=Today()",read(NATIVE/"ManorEcology.cpp"))

    def test_gate_selection_uses_two_real_controls(self):
        bind = read(NATIVE/"ManorPenStation.cpp")
        build = read(PY/"n01_coop.py")
        for role in ("Trough","Pipe","Cistern","ReserveBowl","UseReserve","StandReserve"):
            self.assertIn(role,bind)
            self.assertIn(role,build)
        self.assertIn('mounts["GateReserve"]',build)
        self.assertNotIn("Spare->Bounds",bind)
        self.assertIn("FMath::IsNearlyEqual(Main,Other",bind)
        self.assertIn("if (!Mesh->bHiddenInGame) return false",bind)


if __name__=="__main__":
    unittest.main()
