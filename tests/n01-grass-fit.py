"""Small asset checks, with no editor or rendering. Binary comparison is sampled, never exhaustive."""
import base64
from copy import deepcopy
import json
import math
from pathlib import Path
import struct
import sys
import unittest
from io import BytesIO
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import n01_grass_fit as grass

SOURCE = all((grass.GEOMETRY / (grass.SCAN+suffix)).is_file() for suffix in ("_1k.gltf",".bin"))
ATLAS = all((grass.ATLAS / f"{grass.SCAN}_{key}_8k.jpg").is_file() for key in grass.CHANNELS)


class Grass(unittest.TestCase):
    def test_existing_geometry_and_uv_orientation(self):
        parts = grass.variants()
        sizes = [grass._measure(p) for p in parts]
        self.assertEqual(len({p["name"] for p in parts}), 8)
        self.assertEqual(sum(q["triangles"] for q in sizes), 2951)
        self.assertTrue(all(0 < q["belowCm"] < .6 < q["topCm"] for q in sizes))
        self.assertAlmostEqual(max(q["topCm"] for q in sizes), 28.376, places=3)
        self.assertAlmostEqual(min(q["topCm"] for q in sizes), 4.416, places=3)

    def test_matching_tip_rows_not_full_atlas_resolution(self):
        parts = grass.variants()
        # Same two terminal sections as blade-focus.test.mjs, before optional web bending.
        for index, tip, width in [(2, 170, 6.521), (3, 254, 5.820)]:
            part = parts[index]
            def span(name, fmt):
                rows = list(struct.iter_unpack(fmt, base64.b64decode(part[name])))
                return math.dist(rows[tip-2], rows[tip-1])
            self.assertAlmostEqual(span("position", "<3f")*1000, width, places=3)
            self.assertAlmostEqual(span("uv", "<2f")*8192, 109.139, places=3)

    @unittest.skipUnless(SOURCE, "Missing registered glTF or bin")
    def test_one_local_root_no_display_transforms_no_old_images(self):
        views = grass.selected()
        self.assertEqual(list(views), [p["name"] for p in grass.variants()])
        for name, (view, size) in views.items():
            self.assertEqual(view["nodes"], [dict(name=name, mesh=0)])
            self.assertFalse(set(view) & {"textures", "images", "materials"})
            self.assertEqual(len(view["meshes"]), 1)
            primitive, = view["meshes"][0]["primitives"]
            self.assertNotIn("material", primitive)
            self.assertEqual(view["accessors"][primitive["indices"]]["count"], size["triangles"]*3)
            for v in primitive["attributes"].values():
                self.assertEqual(view["accessors"][v]["count"], size["vertices"])

    @unittest.skipUnless(SOURCE, "Missing registered glTF or bin")
    def test_wrong_mesh_or_different_up_transform_cannot_silently_bind(self):
        path = grass.GEOMETRY
        doc = json.loads((path / "grass_medium_01_1k.gltf").read_text(encoding="utf8"))
        part = grass.variants()[0]
        with (path / "grass_medium_01.bin").open("rb") as source:
            with self.assertRaisesRegex(ValueError, "Accessor"):
                grass.geometry_only(doc, dict(part, uv=grass.variants()[1]["uv"]), source)
            for key in ("rotation", "texCoord"):
                changed = deepcopy(doc)
                if key == "rotation":
                    changed["nodes"][0][key] = [0, 1, 0, 0]
                else:
                    changed["materials"][0]["normalTexture"][key] = 1
                with self.subTest(key=key), self.assertRaises(ValueError):
                    grass.geometry_only(changed, part, source)

    @unittest.skipUnless(ATLAS and grass.MASK.is_file(), "Missing three source maps or independent 8K mask")
    def test_registered_grayscale_mask_and_linear_data(self):
        recipe = grass.atlas()
        self.assertEqual(recipe["opacityMask"], "mask.r")
        self.assertEqual(recipe["maskCoverageThresholds"], [.32, 0, 0, 0])
        self.assertEqual(recipe["srgb"], ["diff"])
        self.assertFalse(recipe["contentVerified"])
        self.assertEqual((recipe["blend"],recipe["twoSided"],recipe["uv"]),("Masked",True,0))
        self.assertEqual((recipe["occlusion"],recipe["roughness"]),("arm.r","arm.g"))

    @unittest.skipUnless(ATLAS, "Missing source maps")
    def test_wrong_mask_depth_size_or_channel(self):
        for size,depth,colour in [(1024,16,0),(8192,8,0),(8192,16,6)]:
            mask = Mock()
            head = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR"+struct.pack(">IIBB",size,size,depth,colour)
            mask.open.return_value = BytesIO(head)
            with self.subTest(size=size, depth=depth, colour=colour), self.assertRaisesRegex(ValueError,"opacity mask"):
                grass.atlas(mask=mask)

    def test_wrong_mask_digest_stops_before_import(self):
        mask = Mock()
        mask.open.return_value = BytesIO(b"another mask")
        with patch.object(grass,"atlas",return_value={}), patch.object(grass,"MASK",mask), patch.object(grass,"verify") as check:
            with self.assertRaisesRegex(ValueError,"opacity mask"):
                grass.verified_sources()
            check.assert_not_called()


    def test_legacy_margin_samples(self):
        # Offsets only identify sections in this historical fixture. Never bind a live UE slot by number.
        fixture = grass.GEOMETRY.parent / "Unreal/Estate.glb"
        if not fixture.is_file():
            self.skipTest("Historical margin fixture not mounted")
        shapes = [(base64.b64decode(p["uv"]), base64.b64decode(p["indices"])) for p in grass.variants()]
        with fixture.open("rb", buffering=0) as source:
            if struct.unpack("<4sIII4s", source.read(20)) != (b"glTF", 2, 497486276, 704260, b"JSON"):
                self.skipTest("Different historical export")

            def sample(at, size):
                source.seek(20 + at)
                return source.read(size)

            def prefix(at, key, count, limit):
                # Parse only a few JSON array entries, without reading the 497 MB file.
                raw = sample(at, limit).decode("utf8")
                tag = '"' + key + '":['
                self.assertTrue(raw.startswith(tag))
                rows, start = [], len(tag)
                for _ in range(count):
                    item, end = json.JSONDecoder().raw_decode(raw, start)
                    rows.append(item)
                    start = end+1
                return rows

            mesh, _ = json.JSONDecoder().raw_decode(sample(3270, 640).decode())
            self.assertEqual(mesh["name"], "Garden_margin")
            table = prefix(376897, "accessors", 20, 3600)
            views = prefix(178645, "bufferViews", 82, 5100)
            mats = prefix(83445, "materials", 4, 1800)
            totals = [0]*len(shapes)
            for primitive, expected in zip(mesh["primitives"][:2], (96, 160)):
                mat = mats[primitive["material"]]
                self.assertEqual(mat["pbrMetallicRoughness"]["baseColorTexture"]["index"], 6)
                self.assertNotIn("alphaMode", mat)
                self.assertTrue(mat["doubleSided"])
                uv, ind = (table[key] for key in (primitive["attributes"]["TEXCOORD_0"], primitive["indices"]))
                self.assertEqual((uv["componentType"], ind["componentType"]), (5126, 5125))
                uv_at, ind_at = (704260+8+views[a["bufferView"]]["byteOffset"] for a in (uv, ind))
                vertex = index = 0
                for _ in range(expected):
                    def matches(tex, faces):
                        if vertex+len(tex)//8 > uv["count"] or index+len(faces)//2 > ind["count"]:
                            return False
                        for offset in (0, len(tex)//16*8, len(tex)-8):
                            actual = struct.unpack("<2f", sample(uv_at+vertex*8+offset, 8))
                            if math.dist(actual, struct.unpack_from("<2f", tex, offset)) > 1e-6:
                                return False
                        last = struct.unpack("<3I", sample(ind_at+(index+len(faces)//2-3)*4, 12))
                        return tuple(i-vertex for i in last) == struct.unpack("<3H", faces[-6:])
                    candidates = [i for i, shape in enumerate(shapes) if matches(*shape)]
                    self.assertTrue(candidates)
                    # A small blade can also be the prefix of a clump.
                    picked = max(candidates, key=lambda i: len(shapes[i][0]))
                    totals[picked] += 1
                    vertex += len(shapes[picked][0])//8
                    index += len(shapes[picked][1])//2
                self.assertEqual((vertex, index), (uv["count"], ind["count"]))
            self.assertEqual(totals, [32]*8)


if __name__ == "__main__":
    unittest.main()
