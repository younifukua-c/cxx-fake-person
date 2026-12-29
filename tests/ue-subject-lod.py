"""Offline guards only. No Unreal session, mesh reduction or asset loads."""
from pathlib import Path
from types import SimpleNamespace
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Unreal/Content/Python"))
from subject_lod import CAST, component_lods, inspect_levels, source_id, sync_record


def row(index, triangles):
    return SimpleNamespace(index=index, is_generated=bool(index), num_triangles=triangles,
                           num_vertices=triangles, num_sections=1, screen_size=1/(index+1))


class Reader:
    def __init__(self):
        self.rows = [row(0, 1000)]
        self.settings = {i: {"ReductionSettings": "()"} for i in (1, 2)}
        self.calls = []

    def list_lods(self, mesh):
        return self.rows

    def regenerate_lod(self, mesh, count, imported, base):
        self.calls.append((count, imported, base))
        self.rows[1:] = [row(1, 403), row(2, 160)]
        return True

    def get_lod_properties(self, mesh, index):
        return self.settings[index]

    def set_lod_properties(self, mesh, index, value):
        self.settings[index] = value


class Trial(unittest.TestCase):
    def setUp(self):
        self.reader = Reader()
        self.properties = {"lod_settings": None, "mesh_clothing_assets": []}
        self.mesh = SimpleNamespace(get_editor_property=self.properties.__getitem__)

    def test_template_mapping_and_shared_mesh_read_only_once(self):
        def entry(name, mode):
            return SimpleNamespace(name=name, sync_option=SimpleNamespace(name=mode))
        properties = dict(forced_lod=-1, min_lod=0,
                          components_to_sync=[entry("Body","DRIVE"), entry("Coat","PASSIVE")],
                          custom_lod_mapping={"Coat": SimpleNamespace(mapping=[0,0,1])})
        sync = sync_record("LODSync", SimpleNamespace(get_editor_property=properties.__getitem__))
        self.assertEqual([p["mode"] for p in sync["order"]], ["DRIVE", "PASSIVE"])
        self.assertEqual(sync["mapping"], {"Coat": [0,0,1]})
        self.reader.rows.append(row(1,350))
        api = SimpleNamespace(get_editor_subsystem=lambda _:self.reader, SkeletalMeshEditorSubsystem=object)
        props = {"leader_pose_component": SimpleNamespace(get_path_name=lambda:"Body")}
        part = SimpleNamespace(get_skeletal_mesh_asset=lambda:self.mesh, get_editor_property=props.__getitem__)
        parts = {"Coat":part, "SecondCoat":part}
        with patch.object(self.reader, "list_lods", wraps=self.reader.list_lods) as read:
            report = component_lods(api, parts, {k:dict(mesh="/Cloth") for k in parts}, [sync])
            read.assert_called_once_with(self.mesh)
        self.assertEqual(report["repeated_meshes"], {"/Cloth":["Coat","SecondCoat"]})
        self.assertEqual(report["levels"]["/Cloth"][1]["triangles"], 350)
        self.assertEqual(report["components"]["Coat"]["leader_pose_component"], "Body")
        self.assertIn("unavailable", report["components"]["Coat"]["anim_class"])
        self.assertFalse(self.reader.calls)

    def test_role_specific_sources(self):
        for keeper in ({}, CAST["father"]):
            with patch.dict(CAST, keeper=keeper), self.assertRaisesRegex(ValueError, "independent"):
                source_id("keeper", "outerwear")
        for part in ("outerwear", "trousers", "footwear"):
            a, b = (source_id(role, part) for role in ("father", "mother"))
            for key in ("source", "body", "package"):
                self.assertNotEqual(a[key], b[key])

    def test_preserve_existing_levels_and_shared_settings(self):
        self.reader.rows.append(row(1, 400))
        report = inspect_levels(self.reader, self.mesh, "footwear")
        self.assertEqual(len(report["existing"]), 2)
        with self.assertRaises(ValueError):
            inspect_levels(self.reader, self.mesh, "footwear", True)
        self.reader.rows.pop()
        self.properties["lod_settings"] = "Shared"
        with self.assertRaises(ValueError):
            inspect_levels(self.reader, self.mesh, "footwear", True)
        self.assertFalse(self.reader.calls)

    def test_refuses_cloth_before_reduction(self):
        self.properties["mesh_clothing_assets"] = ["Active cloth"]
        with self.assertRaisesRegex(ValueError, "cloth"):
            inspect_levels(self.reader, self.mesh, "outerwear", True)
        self.assertFalse(self.reader.calls)

    def test_trial_reports_actual_delta_and_keeps_reference(self):
        report = inspect_levels(self.reader, self.mesh, "footwear", True)
        self.assertEqual(self.reader.calls, [(3, False, False)] * 2)
        self.assertEqual(report["delta_triangles"], [0, 3, 0])
        self.assertEqual(report["existing"][0], report["unsaved_trial"][0])

    def test_changed_base_rejected(self):
        def changed(*args):
            self.reader.rows = [row(0, 777), row(1, 400), row(2, 160)]
            return True
        self.reader.regenerate_lod = changed
        with self.assertRaisesRegex(RuntimeError, "base"):
            inspect_levels(self.reader, self.mesh, "outerwear", True)

    def test_unsuccessful_setting_rejected(self):
        self.reader.set_lod_properties = lambda *args: None
        with self.assertRaisesRegex(RuntimeError, "ratio"):
            inspect_levels(self.reader, self.mesh, "trousers", True)
        self.assertEqual(len(self.reader.calls), 1)


if __name__ == "__main__":
    unittest.main()
