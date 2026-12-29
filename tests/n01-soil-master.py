"""Office-only source and contract checks. No engine, imports, image decoding or full-file hashes."""
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Unreal/Content/Python"))
import n01_soil_master as soil


class SoilSource(unittest.TestCase):
    def test_registry_and_original_headers(self):
        files = soil.sources()
        self.assertEqual(set(files), {"diff", "rough", "nor_gl"})
        self.assertEqual(len({record["md5"] for _, record in files.values()}), 3)
        if not all(path.is_file() for path,_ in files.values()):
            self.skipTest("Missing original farm soil map")
        for size, length in soil.headers().values():
            self.assertEqual(size, (8192, 8192))
            self.assertGreater(length, 0)

    def test_outside_outdoor_pass_never_loads_the_editor(self):
        with patch.dict(soil.os.environ, {"PINEVEIL_OUTDOOR_MODE": "Map"}):
            with self.assertRaisesRegex(RuntimeError, "outdoor asset pass"):
                soil.cultivated_soil(None, None)

    def test_outdoor_flags_are_opt_in_and_checked_before_success(self):
        root = Path(__file__).resolve().parents[1]
        script = (root / "tools/native-ecology.ps1").read_text(encoding="utf8")
        author = (root / "Unreal/Content/Python/outdoor_assets.py").read_text(encoding="utf8")
        for flag, variable in (("CultivatedSoil","CULTIVATED_SOIL"),("GrassSources","GRASS_SOURCES")):
            name = "PINEVEIL_"+variable
            self.assertIn(f"{name}=[int]${flag}.IsPresent",script)
            self.assertIn(f'os.environ.get("{name}") == "1"',author)
        self.assertLess(author.index('report["grass"]'),author.index('report["hen"]'))
        self.assertLess(author.index('report["soil"]'),author.index('report["cultivatedSoil"]'))
        self.assertLess(author.index('report["cultivatedSoil"]'),author.index('report["ok"]'))
        self.assertIn('cultivated_soil(film_graph, verify_maps)',author)

    def test_last_source_fails_before_any_import(self):
        surface = Mock()
        with patch.dict(sys.modules, daily_surfaces=surface), patch.object(
                soil.masters, "verify", side_effect=["a", "b", ValueError("incomplete")]):
            with self.assertRaisesRegex(ValueError, "incomplete"):
                soil._maps(Mock(), soil.CACHE, True)
        surface._owned.assert_not_called()
        surface._texture.assert_not_called()

    def test_check_mode_cannot_fill_missing_package(self):
        surface = Mock()
        surface._owned.side_effect = [object(), object(), None]
        with patch.dict(sys.modules, daily_surfaces=surface), patch.object(soil.masters, "verify", return_value="a"):
            with self.assertRaisesRegex(RuntimeError, "Missing saved"):
                soil._maps(Mock(), soil.CACHE, False)
        surface._texture.assert_not_called()

    def test_policy_checks_all_three_inputs_without_adjusting_lod(self):
        settings = dict(max_texture_size=0, lod_bias=0, never_stream=False,
                        mip_gen_settings="TMGS_FROM_TEXTURE_GROUP", lod_group="TEXTUREGROUP_World")
        surface = Mock()
        tex = surface._texture.return_value
        tex.blueprint_get_size_x.return_value = tex.blueprint_get_size_y.return_value = 8192
        with patch.dict(sys.modules, daily_surfaces=surface), patch.object(soil.masters, "verify", return_value="a"):
            tex.get_editor_property.side_effect = settings.__getitem__
            _, report = soil._maps(Mock(), soil.CACHE, False)
            self.assertEqual(set(report), set(soil.PINS))
            for key, value in [("max_texture_size", 2048), ("lod_bias", 1), ("never_stream", True),
                               ("mip_gen_settings", "TMGS_NO_MIPMAPS")]:
                tex.get_editor_property.side_effect = {**settings, key: value}.__getitem__
                with self.subTest(key=key), self.assertRaisesRegex(RuntimeError, "streaming"):
                    soil._maps(Mock(), soil.CACHE, False)
        tex.set_editor_property.assert_not_called()

    def test_material_routes_match_scan_sampler_and_shared_projection(self):
        # Small input graph fixture only. The serialized UE material still needs Check.
        class Node:
            def __init__(self, name, *inputs, **props):
                self.get_path_name = lambda: name
                self.get_editor_property = props.__getitem__
                self.inputs = inputs

        class Sample(Node):
            pass

        mat = Node("test")
        position = Node("position")
        uv = Node("uv", position, code="return WorldCm.xy / 220.0;")
        pins = {}
        for key, kind in (("diff", "COLOR"), ("rough", "MASKS"), ("nor_gl", "NORMAL")):
            source = Node(f"{soil.masters.LIBRARY}/farm_soil_{key}_8k")
            pins[soil.PINS[key]] = Sample("test:" + key, uv, texture=source, sampler_type=kind)
        editor = SimpleNamespace(get_material_property_input_node=lambda _, name: pins[name],
                                 get_inputs_for_material_expression=lambda _, node: node.inputs)
        samplers = SimpleNamespace(SAMPLERTYPE_COLOR="COLOR", SAMPLERTYPE_NORMAL="NORMAL", SAMPLERTYPE_MASKS="MASKS")
        api = SimpleNamespace(MaterialEditingLibrary=editor, MaterialExpressionTextureSample=Sample,
                              MaterialExpressionWorldPosition=Node, MaterialExpressionCustom=Node,
                              MaterialProperty=SimpleNamespace(**{k: k for k in pins}), MaterialSamplerType=samplers)
        self.assertEqual(soil._samples(api, mat, soil.SCAN)["nor_gl"], pins["MP_NORMAL"])
        with self.assertRaisesRegex(RuntimeError, "Wrong material input"):
            soil._samples(api, mat, soil.GROUND["scan"])
        with patch.dict(pins, MP_NORMAL=pins["MP_ROUGHNESS"]), self.assertRaisesRegex(RuntimeError, "MP_NORMAL"):
            soil._samples(api, mat, soil.SCAN)
        pins["MP_NORMAL"].inputs = (Node("uv2", position, code=uv.get_editor_property("code")),)
        with self.assertRaisesRegex(RuntimeError, "projection mismatch"):
            soil._samples(api, mat, soil.SCAN)


if __name__ == "__main__":
    unittest.main()
