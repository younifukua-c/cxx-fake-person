"""Grass Medium 01 authoring inputs. No editor, mesh generation, downloads or file writes."""
import base64
import hashlib
from copy import deepcopy
import json
import math
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "Unreal/Content/Python"))
from daily_masters import jpeg_size, verify

SCAN = "grass_medium_01"
GEOMETRY = Path("E:/temp/Pineveil/ManorLight/Sources")
ATLAS = Path("E:/temp/Pineveil/LivingEstate/scan-index/originals")
ART = ROOT / "public/art/estate"
FIELDS = {"POSITION": ("position", "VEC3", 12), "NORMAL": ("normal", "VEC3", 12),
          "TEXCOORD_0": ("uv", "VEC2", 8), "indices": ("indices", "SCALAR", 2)}
CLIP = .32  # Authored grass coverage threshold in estate-verge.js.
MASK = ART / "detail/grass-alpha.png"
MASK_SHA256 = "6c661131e4cbea2ff7309937b67a380df3f3cc3fa55be3c99d1247f24b6916f9"
CHANNELS = {"diff": "Diffuse", "nor_gl": "nor_gl", "arm": "arm"}


def registry():
    rows = json.loads((ROOT / "docs/estate-scan-index.json").read_text(encoding="utf8"))
    row, = [r for r in rows if r["id"] == SCAN and r["slot"] == "grass"]
    if row["source"] != "https://polyhaven.com/a/" + SCAN:
        raise ValueError("Unexpected grass source")
    return row["files"]


def atlas(folder=ATLAS, mask=MASK):
    """Read only dimensions and container metadata. Full verification belongs to the asset pass."""
    files = registry()
    paths = {}
    for key, field in CHANNELS.items():
        origin = files[field]
        path = folder / f"{SCAN}_{key}_8k.jpg"
        with path.open("rb") as file:
            if (origin["url"].rsplit("/", 1)[-1] != path.name or path.stat().st_size != origin["size"]
                    or jpeg_size(file) != (8192, 8192)):
                raise ValueError("Check original " + key)
        paths[key] = str(path)
    with mask.open("rb") as file:
        header = file.read(29)
    if (header[:16] != b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
            or struct.unpack(">IIBB", header[16:26]) != (8192, 8192, 16, 0)):
        raise ValueError("Expected the registered 16-bit grayscale opacity mask")
    return dict(paths={**paths, "mask": str(mask)}, uv=0, srgb=["diff"], normal="GL",
                opacityMask="mask.r", clip=CLIP, twoSided=True, metal=0, blend="Masked",
                maskCoverageThresholds=[CLIP, 0, 0, 0], occlusion="arm.r", roughness="arm.g",
                contentVerified=False)


def variants():
    """Keep the original scan order used by existing plant records."""
    return json.loads((ART / "grass.json").read_text(encoding="utf8"))


def _measure(part):
    def values(field, fmt):
        return list(struct.iter_unpack("<" + fmt, base64.b64decode(part[field], validate=True)))

    points = values("position", "3f")
    normals = values("normal", "3f")
    uv = values("uv", "2f")
    faces = values("indices", "3H")
    if not all(math.isfinite(n) for p in points for n in p):
        raise ValueError("Invalid grass shape")
    if len(points) != len(normals) or len(uv) != len(points) or not all(
            abs(math.hypot(*n)-1) < .001 for n in normals):
        raise ValueError("Vertex or normal mismatch")
    if not all(0 <= x <= 1 for pair in uv for x in pair):
        raise ValueError("Expected unmodified UV0")
    seen = set()
    for i, j, k in faces:
        (a,b), (c,d), (e,f) = uv[i], uv[j], uv[k]
        key = tuple(sorted((i,j,k)))
        if key in seen or (c-a)*(f-b)-(e-a)*(d-b) >= 0:
            raise ValueError("Repeated face or changed UV orientation")
        seen.add(key)
    y = [v[1] for v in points]
    return dict(topCm=100*max(y), belowCm=-100*min(y), vertices=len(points), triangles=len(faces),
                radiusCm=100*max(math.hypot(x,z) for x,_,z in points))


def geometry_only(doc, part, binary, *, full=False):
    """Return a single local mesh descriptor using the original .bin. No display transforms or 1K maps."""
    node, = [n for n in doc["nodes"] if n["name"] == part["name"]]
    if (set(node) - {"mesh", "name", "translation"} or node.get("translation", [0,0,0])[1:] != [0,0]
            or not node["name"].endswith("_LOD0")):
        raise ValueError("Unexpected source transform or geometry level")
    buffer, = doc["buffers"]
    if buffer["uri"] != SCAN + ".bin" or binary.seek(0, 2) != buffer["byteLength"]:
        raise ValueError("Unexpected geometry buffer")
    primitive, = doc["meshes"][node["mesh"]]["primitives"]
    if (set(primitive) != {"attributes", "indices", "material"}
            or set(primitive["attributes"]) != set(FIELDS)-{"indices"}):
        raise ValueError("Unexpected grass primitive")
    mat = doc["materials"][primitive["material"]]
    pbr = mat["pbrMetallicRoughness"]
    for ref, channel in ((mat["normalTexture"], "nor_gl"), (pbr["baseColorTexture"], "diff"),
                         (pbr["metallicRoughnessTexture"], "arm")):
        image = doc["images"][doc["textures"][ref["index"]]["source"]]
        if (ref.get("texCoord", 0) or "extensions" in ref or not mat["doubleSided"]
                or image["uri"] != f"textures/{SCAN}_{channel}_1k.jpg"):
            raise ValueError("Unexpected source atlas mapping")
    attributes = {**primitive["attributes"], "indices": primitive["indices"]}
    accessors, views, remap = [], [], {}
    for channel, (field, kind, width) in FIELDS.items():
        acc = doc["accessors"][attributes[channel]]
        view = doc["bufferViews"][acc["bufferView"]]
        length = acc["count"] * width
        if (length < 16 or acc["type"] != kind or acc["componentType"] != (5123 if width == 2 else 5126)
                or "sparse" in acc or view["buffer"] != 0 or "byteStride" in view
                or acc.get("byteOffset", 0)+length > view["byteLength"]
                or view.get("byteOffset", 0)+view["byteLength"] > buffer["byteLength"]):
            raise ValueError("Unsupported layout " + field)
        raw = base64.b64decode(part[field], validate=True)
        # Full stream comparison belongs to the opt-in asset pass.
        span = length if full else 16
        for offset in ((0,) if full else (0, length-16)):
            binary.seek(view.get("byteOffset", 0)+acc.get("byteOffset", 0)+offset)
            if len(raw) != length or raw[offset:offset+span] != binary.read(span):
                raise ValueError("Accessor differs from registered geometry " + field)
        remap[channel] = len(accessors)
        accessors.append(dict(acc, bufferView=len(views)))
        views.append(view)
    label = node["name"]
    prim = dict(indices=remap.pop("indices"), attributes=remap)
    model = dict(asset=doc["asset"], scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name=label, mesh=0)],
                 meshes=[dict(name=label, primitives=[prim])], buffers=[buffer], bufferViews=views, accessors=accessors)
    return deepcopy(model), _measure(part)


def selected(folder=GEOMETRY, *, full=False):
    """Transient glTF views, referenced relative to the original folder. No omitted material fallback."""
    doc = json.loads((folder / f"{SCAN}_1k.gltf").read_text(encoding="utf8"))
    with (folder / f"{SCAN}.bin").open("rb", buffering=0) as source:
        parts = variants()
        if len(parts)!=8 or len({p["name"] for p in parts})!=len(parts):
            raise ValueError("Missing or duplicate grass variant")
        return {p["name"]: geometry_only(doc, p, source, full=full) for p in parts}


def verified_sources():
    """Read the original streams and textures on the isolated authoring host. No import or placement."""
    recipe = atlas()
    digest = hashlib.sha256()
    with MASK.open("rb") as source:
        for block in iter(lambda: source.read(1024*1024), b""):
            digest.update(block)
    if digest.hexdigest()!=MASK_SHA256:
        raise ValueError("Incorrect grass opacity mask")
    files = registry()
    hashes = {k: verify(Path(recipe["paths"][k]), files[field]) for k,field in CHANNELS.items()}
    meshes = selected(full=True)
    recipe.update(sha256=dict(hashes, mask=MASK_SHA256), contentVerified=True,
                  shapes={name: pair[1] for name,pair in meshes.items()}, imported=False, rendered=False)
    return recipe
