"""Check the UE editor boundary without launching the editor or contacting Epic."""
from pathlib import Path
import json
import os
import re
from types import SimpleNamespace as Obj
import sys
import unittest
from unittest.mock import Mock, patch

CONTENT = Path(__file__).resolve().parents[1] / "Unreal/Content"
sys.path.insert(0, str(CONTENT / "Python"))
paths = Obj(project_content_dir=lambda: str(CONTENT), convert_relative_path_to_full=str)
ue = Obj(Paths=paths, MetaHumanCharacter=type("Study", (), {}), Actor=type("Actor", (), {}),
         MetaHumanCharacterEditorSubsystem=object, get_editor_subsystem=Mock(), EditorAssetLibrary=Mock(),
         MetaHumanCharacterEditorBuildParameters=Obj, get_default_object=lambda bp: bp(),
         MetaHumanDefaultPipelineType=Obj(OPTIMIZED=1, CINEMATIC=0),
         MetaHumanQualityLevel=Obj(HIGH=2), log=Mock())
with patch.dict(sys.modules, unreal=ue):
    import assemble_subject as entry
    import subject_binding as binding
    import subject_catalog as catalog
    import build_household as build

system, lib = entry.system, entry.lib


class Assembly(unittest.TestCase):
    def setUp(self):
        system.reset_mock()
        lib.reset_mock()
        self.slots = {"Character", "Outfits", *entry.LOOK["father"][4]}
        self.actor = ue.MetaHumanCharacter()
        self.actor.has_high_resolution_textures = True
        self.actor.internal_collection = Obj(default_instance=Obj(get_slot_selection_data=lambda: [
            Obj(selection=Obj(slot_name=s)) for s in self.slots]))
        self.body = dict(entry.cast["father"]["body"])
        self.points = [Obj(x=i, y=0, z=0) for i in range(79)]
        self.meta = {"PineveilStory": "father", "PineveilWardrobe": "1"}
        lib.get_metadata_tag.side_effect = lambda model, key: self.meta.get(key)
        lib.load_asset.side_effect = lambda path: self.actor if "/People/" in path else self.mesh
        self.mesh = Obj(get_editor_property=lambda k: Obj(get_path_name=lambda: "BodySkeleton"))
        lib.does_directory_exist.return_value = False
        lib.list_assets.return_value = ["BP_Father", "Body"]
        lib.find_asset_data.side_effect = lambda p: Obj(asset_class_path=Obj(
            asset_name="Blueprint" if p.startswith("BP_") else "SkeletalMesh"))
        lib.load_blueprint_class.return_value = ue.Actor
        system.get_face_landmarks.side_effect = lambda model: self.points
        system.get_body_constraints.side_effect = lambda model: [
            Obj(name=k, target_measurement=v, is_active=True) for k, v in self.body.items()]
        system.try_add_object_to_edit.return_value = True
        system.can_build_meta_human.return_value = True

    def test_options(self):
        flag = "-PineveilRole=father"
        self.assertEqual(entry.options(flag), ("father", "Cinematic", False))
        self.assertEqual(entry.options(flag + " -PineveilPipeline=Optimized -PineveilCheckOnly"),
                         ("father", "Optimized", True))
        self.assertTrue(entry.options(flag + ' "-PineveilCheckOnly"')[2])
        for value in ["", "-PineveilRole=unknown", flag + " " + flag, flag + " -PineveilPipeline=Other",
                      flag + " -PineveilCheckOnly=1", flag + " -pineveilpipeline=Optimized"]:
            with self.assertRaises(ValueError):
                entry.options(value)

    def test_missing_requested_subject_does_not_pass_a_partial_household_check(self):
        with patch.dict(sys.modules, unreal=ue):
            import check_household as check
        with patch.object(lib, "does_asset_exist", return_value=False), \
                self.assertRaisesRegex(RuntimeError, "MH_ZhouYe"):
            check.check_household("-PineveilRole=keeper")
        lib.load_asset.assert_not_called()

    def test_keeper_readback_does_not_require_or_overwrite_the_household(self):
        with patch.dict(sys.modules, unreal=ue):
            import check_household as check
        self.body = dict(entry.cast["keeper"]["body"])
        self.meta.update(PineveilStory="keeper", PineveilSculptBase=catalog.preset("keeper", sculpt=True))
        self.actor.get_path_name = lambda: catalog.source("keeper")
        with patch.object(lib, "does_asset_exist", side_effect=lambda path: path == catalog.source("keeper")), \
                patch.object(ue.Paths, "project_saved_dir", return_value="Saved", create=True), \
                patch.object(Path, "write_text", autospec=True) as write:
            check.check_household("-PineveilRole=keeper")
        write.assert_called_once()
        file, text = write.call_args.args
        self.assertEqual(file.name, "HouseholdReport-keeper.json")
        report = json.loads(text)
        self.assertEqual(set(report), {"keeper"})
        self.assertEqual(len(report["keeper"]["landmarks"]), 79)
        self.assertEqual(report["keeper"]["body"], self.body)
        lib.load_asset.assert_called_once_with(catalog.source("keeper"))

    def test_check_does_not_build_or_require_saved_report(self):
        report = entry.assemble("father", "Optimized", True)
        self.assertEqual(report["source"], "/Game/Pineveil/People/" + entry.cast["father"]["asset"])
        self.assertNotIn("actors", report)
        system.build_meta_human.assert_not_called()
        system.remove_object_to_edit.assert_called_once_with(self.actor)

    def test_keeper_requires_own_path_preset_and_active_pins(self):
        self.body = dict(entry.cast["keeper"]["body"])
        self.meta["PineveilStory"] = "keeper"
        self.actor.get_path_name = lambda: catalog.source("keeper")
        with self.assertRaisesRegex(RuntimeError, "Unverified sculpt"):
            entry.assemble("keeper", "Optimized", True)
        self.meta["PineveilSculptBase"] = catalog.preset("keeper", sculpt=True)
        self.actor.get_path_name = lambda: catalog.source("father")
        with self.assertRaisesRegex(RuntimeError, "Unverified sculpt"):
            entry.assemble("keeper", "Optimized", True)
        self.actor.get_path_name = lambda: catalog.source("keeper")
        self.slots = {"Character", "Outfits", *entry.LOOK["keeper"][4]}
        self.assertEqual(entry.assemble("keeper", "Optimized", True)["body"], self.body)
        pins = system.get_body_constraints(self.actor)
        shoulder = next(pin for pin in pins if pin.name == "Across Shoulder")
        system.get_body_constraints.side_effect = lambda asset: pins
        for active, value in [(False, 40), (True, 39), (True, float("nan"))]:
            shoulder.is_active, shoulder.target_measurement = active, value
            with self.assertRaisesRegex(RuntimeError, "Across Shoulder"):
                entry.assemble("keeper", "Optimized", False)
        system.build_meta_human.assert_not_called()

    def test_bad_source_stops_build_and_releases_subject(self):
        for reason in ["Hair", "Outfits", "rig", "texture", "body", "landmarks", "wardrobe"]:
            with self.subTest(reason=reason):
                self.setUp()
                if reason == "rig":
                    system.can_build_meta_human.return_value = False
                elif reason == "texture":
                    self.actor.has_high_resolution_textures = False
                elif reason == "body":
                    self.body["Across Shoulder"] += 1
                elif reason == "landmarks":
                    self.points.pop()
                elif reason == "wardrobe":
                    self.meta.pop("PineveilWardrobe")
                else:
                    self.slots.remove(reason)
                with self.assertRaises(RuntimeError):
                    entry.assemble("father", "Optimized", False)
                system.build_meta_human.assert_not_called()
                system.remove_object_to_edit.assert_called_once_with(self.actor)

    def test_existing_game_assembly_can_only_be_inspected(self):
        lib.does_directory_exist.return_value = True
        self.assertEqual(entry.assemble("father", "Optimized", True)["actors"], ["BP_Father"])
        with self.assertRaisesRegex(RuntimeError, "Preserving"):
            entry.assemble("father", "Optimized", False)
        system.build_meta_human.assert_not_called()

    def test_game_high_and_cine_use_separate_outputs(self):
        for name, code in [("Optimized", 1), ("Cinematic", 0)]:
            report = entry.assemble("father", name, False)
            args = system.build_meta_human.call_args.args[1]
            self.assertEqual(args.pipeline_type, code)
            if code:
                self.assertEqual(args.pipeline_quality, 2)
            self.assertEqual(args.absolute_build_path, "/Game/Pineveil/" + name)
            self.assertEqual(args.common_folder_path, args.absolute_build_path + "/Common")
            self.assertEqual(report["meshes"], {"Body": "BodySkeleton"})

    def test_unbound_mesh_and_non_actor_blueprint_rejected(self):
        self.mesh = Obj(get_editor_property=lambda k: None)
        with self.assertRaisesRegex(RuntimeError, "Unbound"):
            entry.assemble("father", "Optimized", False)
        self.setUp()
        lib.load_blueprint_class.return_value = object
        with self.assertRaisesRegex(RuntimeError, "no actor"):
            entry.assemble("father", "Optimized", False)

    def test_real_packages_have_distinct_identity_and_wardrobe_references(self):
        people = set()
        installed = catalog.selected("", lambda p: (CONTENT / (p[6:] + ".uasset")).exists())
        self.assertTrue({"father", "mother", "ranger"} <= set(installed))
        for role, spec in installed.items():
            with (CONTENT / "Pineveil/People" / (spec["asset"] + ".uasset")).open("rb") as f:
                header = f.read(1024 * 1024)
            self.assertEqual(header[:4], bytes.fromhex("c1832a9e"))
            for name in ["/Game/Pineveil/People/" + spec["asset"], "Outfits", "PineveilStory"]:
                self.assertGreaterEqual(header.find(name.encode()), 0, f"{role} {name}")
            # Distinguish a true registry value from a property name in
            # the name table, which can also be present for false flags.
            for field in ["bHasFaceDNABlendshapes", "bHasHighResolutionTextures"]:
                tag = field.encode() + b"\x00\x05\x00\x00\x00True\x00"
                self.assertGreaterEqual(header.find(tag), 0, f"{role} {field}")
            for key, item in entry.LOOK[role][4].items():
                self.assertGreaterEqual(header.find(f"WI_{key}_{item}".encode()), 0, f"{role} {item}")
            people.add(spec["asset"])
        self.assertEqual(len(people), len(installed))


class Binding(unittest.TestCase):
    def test_keeper_inputs_and_missing_plugin_are_distinct_from_a_finished_subject(self):
        plugin = Path(os.environ.get("PINEVEIL_MH_CONTENT",
                      "E:/Epic Games/UE_5.9/Engine/Plugins/MetaHuman/MetaHumanCharacter/Content"))
        missing = catalog.study_inputs("keeper", plugin / "missing")
        self.assertEqual(set(missing.values()), {"missing"})
        self.assertIn(catalog.preset("keeper", sculpt=True), missing)
        self.assertIn(catalog.preset("keeper"), missing)
        self.assertNotIn(catalog.source("father"), missing)
        if plugin.is_dir():
            self.assertEqual(set(catalog.study_inputs("keeper", plugin).values()), {"header_found"})

    def test_editor_can_update_landmark_array_in_place(self):
        points = [Obj(x=-1, y=0, z=0) for _ in range(79)]
        points[64].y = 1
        editor = Mock()
        editor.get_face_landmarks.return_value = points
        with patch.object(ue, "Vector", create=True):
            with self.assertRaisesRegex(RuntimeError, "Head did not change"):
                build.fit_face(editor, object(), catalog.CAST["keeper"])
            editor.commit_face_state.side_effect = lambda _: setattr(points[64], "y", 1.1)
            build.fit_face(editor, object(), catalog.CAST["keeper"])

    def test_only_requested_local_study_is_created(self):
        self.assertEqual(set(catalog.selected("")), {"father", "mother", "ranger"})
        self.assertEqual(list(catalog.selected("-PineveilRole=keeper")), ["keeper"])
        self.assertEqual(set(catalog.selected("", lambda _: True)), set(catalog.CAST))
        for cmd in ("-PineveilRole=son", "-PineveilRole=keeper -PineveilRole=father"):
            with self.assertRaises(ValueError):
                catalog.selected(cmd)
        # Explicit creation never edits a conflicting or already authored asset.
        lib.does_asset_exist.return_value = True
        asset = ue.MetaHumanCharacter()
        lib.load_asset.side_effect = None
        lib.load_asset.return_value = asset
        lib.get_metadata_tag.side_effect = None
        with patch.object(ue, "SystemLibrary", Obj(get_command_line=lambda: "-PineveilRole=keeper"), create=True), \
                patch.object(ue, "AssetToolsHelpers", Mock(), create=True):
            lib.get_metadata_tag.return_value = "father"
            with self.assertRaisesRegex(RuntimeError, "Conflicting"):
                build.main()
            lib.get_metadata_tag.return_value = "keeper"
            build.main()
            lib.load_asset.assert_called_with("/Game/Pineveil/People/MH_ZhouYe")
            ue.AssetToolsHelpers.get_asset_tools.return_value.create_asset.assert_not_called()

    def test_story_ids_and_shape_are_not_a_second_copy_of_the_father(self):
        records = {key: catalog.authoring_record(key) for key in entry.cast}
        self.assertEqual({v["id"]: v["starting_age"] for v in records.values()},
                         {"zhou": 20, "mom": 45, "dad": 45, "gu": 42})
        self.assertEqual(records["keeper"]["height_cm"], 180)
        self.assertEqual(set(entry.LOOK), set(entry.cast))
        dims = set(entry.cast["father"]["body"])
        for key, spec in entry.cast.items():
            self.assertEqual(set(spec["face"]), set(build.REGIONS))
            self.assertEqual(set(spec["body"]), dims)
            self.assertTrue(all(len(row) == 3 for row in spec["face"].values()))
            self.assertEqual(len(set(v["asset"] for v in records.values())), 4)
            self.assertEqual(len([k for k in entry.cast if entry.cast[k]["face"] == spec["face"]]), 1)
            self.assertNotEqual(catalog.folder(key), catalog.source(key))
        self.assertNotIn("Beard", entry.LOOK["keeper"][4])
        self.assertNotEqual(entry.LOOK["keeper"][4]["Hair"], entry.LOOK["father"][4]["Hair"])
        catalog.distinct_subjects(records)
        for field in ("asset", "actor", "body_mesh", "face_mesh"):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "Duplicate"):
                catalog.distinct_subjects({"father": {field: "Shared"}, "keeper": {field: "shared"}})

    def test_body_influences_are_read_without_committing(self):
        modifier = Mock()
        modifier.get_num_vertices.return_value = 4
        weights = [{b: .7, "spine_04": .3} for b in ("upperarm_r", "lowerarm_l", "hand_r", "calf_r")]
        modifier.get_vertex_weights.side_effect = lambda i: weights[i]
        with patch.object(ue, "SkinWeightModifier", lambda: modifier, create=True):
            self.assertEqual(binding.skin_stats("mesh")["blended"], 4)
            for value in ({"hand_r": 1}, {"hand_r": float("nan")}, {"hand_r": .4}):
                weights[2] = value
                with self.assertRaises(RuntimeError):
                    binding.skin_stats("mesh")
            modifier.commit_weights_to_skeletal_mesh.assert_not_called()

    def test_actor_binding_is_by_component_and_bone_not_preview_material_index(self):
        def obj(name):
            return Obj(get_path_name=lambda: name, get_name=lambda: name.split("/")[-1])

        def part(kind):
            role_path = catalog.folder("keeper") + "/" + kind
            mesh = obj(role_path)
            mesh.get_editor_property = lambda _: obj("/Game/Common/Base")
            return Obj(get_skeletal_mesh_asset=lambda: mesh, get_material_slot_names=lambda: ["M_DG_bodyShapeC_Shirt"],
                       get_material=lambda i: obj("M_Cloth"), get_num_materials=lambda: 1,
                       get_num_bones=lambda: len(bones), get_bone_name=lambda i: bones[i])

        bones = list(binding.BODY | binding.FACE)
        parts = {"Body": part("Body"), "Face": part("Face")}
        lib.get_tag_values.return_value = {"MaxBoneInfluences": "12"}
        lib.load_blueprint_class.return_value = obj("/Game/Test/Real_C")
        lib.does_asset_exist.return_value = False
        editor = Obj(get_vector_parameter_names=lambda _: ["diffuse_color"])
        with patch.object(binding, "components", return_value=(parts, {})), \
                patch.object(binding, "reference_pose", return_value={}), \
                patch.object(ue, "MaterialEditingLibrary", editor, create=True):
            row = binding.inspect_actor("keeper", "bp")
            self.assertEqual(row["actor"], "/Game/Test/Real_C")
            self.assertEqual(row["id"], "zhou")
            self.assertTrue(row["default_garment"])
            self.assertEqual(row["parts"]["Body"]["materials"][0]["srgb"], "514960")
            self.assertFalse(row["review_motion"])
            with self.assertRaisesRegex(RuntimeError, "shared"):
                binding.inspect_actor("father", "bp")
            bones.remove("facial_c_jaw")
            with self.assertRaisesRegex(RuntimeError, "facial_c_jaw"):
                binding.inspect_actor("keeper", "bp")
            bones.append("facial_c_jaw")
            bones.remove("hand_r")
            with self.assertRaisesRegex(RuntimeError, "hand_r"):
                binding.inspect_actor("keeper", "bp")
            lib.get_tag_values.return_value = {"MaxBoneInfluences": "1"}
            with self.assertRaisesRegex(RuntimeError, "Rigid"):
                binding.inspect_actor("keeper", "bp")

    def test_catalogue_and_rig_uses_existing_local_plugin_assets(self):
        mh = Path(os.environ.get("PINEVEIL_MH_CONTENT",
                  "E:/Epic Games/UE_5.9/Engine/Plugins/MetaHuman/MetaHumanCharacter/Content"))
        if not mh.is_dir():
            self.skipTest("Requires the UE 5.9 MetaHuman plugin content")

        def header(path):
            with path.open("rb") as f:
                return f.read(1024 * 1024)

        skeleton = "Female/Medium/NormalWeight/Body/metahuman_base_skel"
        bones = header(mh / (skeleton + ".uasset"))
        for bone in binding.BODY:
            self.assertIn(bone.encode() + b"\x00", bones, bone)
        face = header(mh / "Face/Face_Archetype_Skeleton.uasset").lower()
        for bone in binding.FACE:
            self.assertIn(bone.encode() + b"\x00", face, bone)
        for take in binding.PHASES.values():
            clip = header(mh / ((binding.LOCOMOTION + take).split("/", 2)[-1] + ".uasset"))
            self.assertIn(b"/Script/Engine.AnimSequence", clip, take)
            self.assertIn(skeleton.encode(), clip, take)
            length, = re.findall(rb"SequenceLength\x00....([0-9.]+)\x00", clip, re.S)
            samples, = re.findall(rb"NumberOfSampledKeys\x00....([0-9]+)\x00", clip, re.S)
            self.assertGreater(float(length), 0)
            self.assertGreater(int(samples), 1)
        for preset, _, _, _, slots in entry.LOOK.values():
            self.assertTrue((mh / "Optional/Presets" / (preset + ".uasset")).is_file())
            for slot, code in slots.items():
                group = {"Mustache": "Mustaches", "Beard": "Beards"}.get(slot, slot)
                path = mh / "Optional/Grooms/Bindings" / group / f"WI_{slot}_{code}.uasset"
                self.assertTrue(path.is_file(), path)
        for role, profile in catalog.CAST.items():
            if profile.get("sculpt_from_preset"):
                base = catalog.preset(role,sculpt=True)
                source = header(mh / (base.removeprefix("/MetaHumanCharacter/")+".uasset"))
                self.assertIn(base.encode(), source)
                self.assertIn(b"/Script/MetaHumanCharacter.MetaHumanCharacter", source)
        root = mh / "Optional/Clothing"
        wi = header(root / "WI_DefaultGarment.uasset")
        for variant in "ABCDEF":
            name = "bodyShape" + variant
            base = root / "DefaultGarment/ClothAssets" / name
            cloth = header(next(base.rglob(name + "_CombinedSkelMesh.uasset")))
            for key in [b"MaxBoneInfluences", b"LODs"]:
                value, = re.findall(key + rb"\x00....([0-9]+)\x00", cloth, re.S)
                self.assertGreater(int(value), 1)
            for section in ("Shirt", "Short"):
                slot = "M_DG_" + name + "_" + section
                self.assertIn(slot.encode(), wi, slot)
                material = header(base / "Materials" / (slot + ".uasset"))
                for field in (b"diffuse_color", b"_Normal", b"_AO", b"_StitchMask"):
                    self.assertIn(field, material, slot + " " + field.decode())


if __name__ == "__main__":
    unittest.main()
