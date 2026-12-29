"""Small adversarial cases. Do not import UE or open local animation or garment sources."""
from pathlib import Path
import sys
from types import SimpleNamespace as Obj
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"Unreal/Content/Python"))
import daily_motion as daily
import subject_release as gate
from subject_reach import hand_offsets, check_reference


class Approval(unittest.TestCase):
    def test_no_implicit_write_or_implicit_receipt(self):
        cmd = "-PineveilRole=father -PineveilDaily=reach -PineveilRevision="+"1"*40
        for extra in ("", " -PineveilCreateApproved -PineveilCheckOnly", " -PineveilCheckOnly"*2,
                      " -PineveilRole=keeper -PineveilCreateApproved", " -PineveilCreateDaily -PineveilCheckOnly",
                      " -PineveilCheckOnly -PineveilMotion=old.json"):
            with self.assertRaises(ValueError):
                gate.selection(cmd+extra)
        self.assertEqual(gate.selection(cmd+" -PineveilCheckOnly"), ("father", "reach", False, "1"*40))
        with self.assertRaises(ValueError):
            daily.publish(None, ["-PineveilCreateApproved"], "take", None, {}, {})

    def test_missing_grant_and_wrong_revision_stop_before_loading(self):
        with patch.dict(gate.CAST["father"], motion_approvals={}):
            with self.assertRaisesRegex(ValueError, "explicit"):
                gate.approved_source("father", "reach", "1"*40)
        with patch.object(gate.subprocess, "check_output", return_value=b"2"*40):
            with self.assertRaisesRegex(ValueError, "revision"):
                gate.committed("1"*40, [])

    def test_exact_binding_not_just_basename(self):
        outfit = {c: dict(size="sample", pattern=c) for c in gate.FITTED["chair_layered"]}
        base = gate.actor_folder("father")
        meshes = {c: base+"/"+c+"."+c for c in outfit}
        parts = {c: dict(mesh=path, fit=dict(status="aligned"), skin=dict(status="read")) for c,path in meshes.items()}
        items = {c: dict(pipeline="Outfits", wardrobe_item="/Game/WI_"+c) for c in outfit}
        grant = dict(actor=base+"/A.A_C", body_mesh=base+"/B.B", face_mesh=base+"/F.F",
                     wardrobe_items=outfit, skeleton="/Game/S.S", clothing_meshes=meshes,
                     clothing_sha256={c:"a"*64 for c in outfit})
        row = dict(grant, role="father", body_skeleton=grant["skeleton"], body_dna_sha256="b"*64,
                   measurements={}, default_garment=False, parts=parts,
                   game=dict(issues=[], clothing={c: [c] if c=="footwear" else c for c in outfit}),
                   requested_items=dict(Outfits=[v["wardrobe_item"] for v in items.values()]))
        inputs = {c+"_source":dict(file=c+".glb", status="approved") for c in outfit}
        with patch.dict(gate.CAST["father"], wardrobe_items=outfit, body_dna_sha256="b"*64, **inputs), \
             patch.object(gate, "sized_items", return_value=items), \
             patch.object(gate, "garment_source", return_value=dict(sha256="a"*64)):
            gate.check_actor("father", row, grant)
            for path in ("/Game/Preview", "/Game/Developers", "/Game/Wrong"):
                parts["outerwear"]["mesh"] = path+"/outerwear.outerwear"
                with self.assertRaises(ValueError):
                    gate.check_actor("father", row, grant)
            parts["outerwear"]["mesh"] = meshes["outerwear"]
            inputs["footwear_source"]["status"] = "fitting_only"
            with self.assertRaises(ValueError):
                gate.check_actor("father", row, grant)
            row["requested_items"]["Outfits"].pop()
            with self.assertRaisesRegex(ValueError, "bindings"):
                gate.check_actor("father", row, grant)

    def test_two_independent_wrist_frames_and_bad_references(self):
        sockets = {s:dict(at=[x,0,0], rotation=[0,0,0,1]) for s,x in (("l",-2),("r",3))}
        curves = hand_offsets(sockets)
        self.assertEqual(len(curves), 14)
        self.assertEqual([curves["PV_objectInHand_"+s+"_X"] for s in "lr"], [-2., 3.])
        sockets["r"]["rotation"][3] = 2
        with self.assertRaises(ValueError):
            hand_offsets(sockets)
        for bad in ([0]*6, [0]*7, [0]*6+[float("nan")]):
            with self.assertRaises(ValueError):
                check_reference(dict(hand_l=bad))

    def test_extra_tracks_and_scaled_keys_rejected(self):
        bones, floats = ["hand_l"], ["PV_objectInHand_l_X"]
        model = Obj(get_number_of_keys=lambda:2, get_bone_track_names=lambda:bones)
        clip = Obj(get_editor_property=lambda _:model, get_play_length=lambda:1/60, get_path_name=lambda:"test")
        tr = Obj(translation=Obj(x=0,y=0,z=0), rotation=Obj(x=0,y=0,z=0,w=1), scale3d=Obj(x=1,y=1,z=1))
        ue = Obj(RawCurveTrackTypes=Obj(RCT_FLOAT=0), AnimPoseEvaluationOptions=Obj, AnimPoseSpaces=Obj(LOCAL=0),
                 AnimationLibrary=Obj(get_float_keys=lambda *_:([0],[1.]), get_animation_curve_names=lambda *_:floats),
                 AnimPoseExtensions=Obj(get_anim_pose_at_frame=lambda *_:0, get_bone_pose=lambda *_:tr))
        args = (ue, clip, dict(hand_l=[[0]*6+[1]]*2), {floats[0]:1.})
        daily.read_back(*args)
        for group in (bones, floats):
            group.append("stale")
            with self.assertRaises(RuntimeError):
                daily.read_back(*args)
            group.pop()
        tr.scale3d.z = .8
        with self.assertRaises(RuntimeError):
            daily.read_back(*args)


if __name__ == "__main__":
    unittest.main()
