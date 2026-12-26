"""Create isolated PBR finishes in a Python commandlet. Only bind actor overrides in game."""
import hashlib
from pathlib import Path

import unreal as ue
from daily_space import STANDARD


ROOT = "/Game/Pineveil/Daily/Surfaces"
ORIGINAL = "/Game/Pineveil/Manor/Geometry/Estate"
SOURCES = Path("E:/temp/Pineveil")
STAMP = "PineveilDailySurface"
CHANNELS = ("diff", "nor_gl", "rough")
# Verified against https://api.polyhaven.com/files/roof_tiles. The old 2k
# albedo cache is truncated. Keep the original 2k surface response maps.
ROOF_SOURCE = {
    "diff": ("1k", "525e8cac13027e36f47844f3240fdde8"),
    "nor_gl": ("2k", "4f1ae2a802acfbaa0947a8547eb6a5f4"),
    "rough": ("2k", "07c73636adaf8ce477749565e822bd6c"),
}

# Keep the original tuple format for the ownership stamp on existing materials.
# Keys are PineFinish IDs from the source mesh, never slot positions.
SCANS = {kind: (s["folder"], s["scan"], s["sourceTier"], s["projectionCm"])
         for kind, s in STANDARD["surfaces"].items()}
FINISHES = {int(key): (f["surface"], tuple(map(float, f["linearTint"])), *f["roughness"])
            for key, f in STANDARD["finishes"].items()}
TARGETS = {
    "Estate_soil": (0,),
    "Courtyard_setts": (1,),
    "Entry_porch": (14, 11, 158),
    "Outhouse": (15, 12, 11, 24, 14, 25, 26),
    "Hayloft": (12, 11, 14, 15),
    "Oak_floor": (200, 201, 202),
    "desk": (301, 302, 303, 304),
    "tea": (301, 302, 303, 304),
    "dining": (301, 302, 303, 304),
    **{"dining_" + side: (301, 303, 304, 332) for side in ("near", "far", "east", "west")},
    "sofa": (301, 302, 317),
    "fireside": (301, 302, 322),
    "Lodge": (11, 134, 135),
}


def _material_path(key, root=ROOT):
    return f"{root}/M_{FINISHES[key][0]}_{key}"


def _slots(mesh, tag):
    """Match both imported slot and source material before making any overrides."""
    expected = f"{ORIGINAL}/StaticMeshes/{tag}.{tag}"
    if not mesh or mesh.get_path_name() != expected:
        raise RuntimeError(f"Expected original geometry {expected}, found {mesh}")
    slots = mesh.get_editor_property("static_materials")
    names = [str(slot.get_editor_property("material_slot_name")) for slot in slots]
    for key in TARGETS[tag]:
        name = f"PineFinish{key}"
        if names.count(name) != 1:
            raise RuntimeError(f"{tag} needs exactly one {name} slot, found {names}")
        index = names.index(name)
        source = mesh.get_material(index)
        if not source or source.get_path_name() != f"{ORIGINAL}/Materials/{name}.{name}":
            raise RuntimeError(f"Unexpected original material at {tag}.{name}: {source}")
        yield key, index, source


def _originals():
    """Validate all local sources before the first asset import."""
    result = {}
    for kind, (folder, slug, size, _) in SCANS.items():
        for channel in CHANNELS:
            resolution = ROOF_SOURCE[channel][0] if kind == "Roof" else size
            file = SOURCES / folder / f"{slug}_{channel}_{resolution}.jpg"
            data = file.read_bytes()
            if kind == "Roof" and hashlib.md5(data, usedforsecurity=False).hexdigest() != ROOF_SOURCE[channel][1]:
                raise RuntimeError(f"Roof input differs from the verified source: {file}")
            if not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
                raise RuntimeError(f"Incomplete Poly Haven source {file}")
            result[kind, channel] = file, hashlib.sha256(data).hexdigest()
    return result


def _owned(path, asset_type, stamp):
    if not ue.EditorAssetLibrary.does_asset_exist(path):
        return None
    asset = ue.load_asset(path)
    if not isinstance(asset, asset_type) or ue.EditorAssetLibrary.get_metadata_tag(asset, STAMP) != stamp:
        raise RuntimeError(f"Refusing to replace unrecognised or changed asset {path}")
    return asset


def _save(asset, stamp):
    lib = ue.EditorAssetLibrary
    lib.set_metadata_tag(asset, STAMP, stamp)
    if not lib.save_loaded_asset(asset, False):
        raise RuntimeError(f"Unable to save {asset.get_path_name()}")


def _texture(file, channel, digest, root=ROOT):
    path = f"{root}/{file.stem}"
    settings = ue.TextureCompressionSettings
    compression = {"diff": settings.TC_DEFAULT, "nor_gl": settings.TC_NORMALMAP,
                   "rough": settings.TC_MASKS}
    properties = {"compression_settings": compression[channel],
                  "srgb": channel == "diff", "flip_green_channel": channel == "nor_gl"}
    texture = _owned(path, ue.Texture2D, digest)
    if texture is None:
        task = ue.AssetImportTask()
        for prop, value in {"filename": str(file), "destination_path": root,
                            "automated": True, "replace_existing": False, "save": False}.items():
            task.set_editor_property(prop, value)
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        items = list(task.get_objects())
        if len(items) != 1 or not isinstance(items[0], ue.Texture2D):
            raise RuntimeError(f"Failed to import {file}: {items}")
        texture = items[0]
        if texture.get_path_name() != path + "." + file.stem:
            raise RuntimeError(f"Unexpected import path {texture.get_path_name()}")
        for prop, value in properties.items():
            texture.set_editor_property(prop, value)
        _save(texture, digest)
    if any(texture.get_editor_property(k) != v for k, v in properties.items()):
        raise RuntimeError(f"Incorrect texture compression, colour space or normal convention: {path}")
    return texture


def _material(key, textures, root=ROOT):
    kind, tint, low, high = FINISHES[key]
    path = _material_path(key, root)
    stamp = f"PBR1:{key}:{FINISHES[key]}:{SCANS[kind]}"
    mat = _owned(path, ue.Material, stamp)
    if mat is not None:
        return mat
    mat = ue.AssetToolsHelpers.get_asset_tools().create_asset(
        path.rsplit("/", 1)[1], root, ue.Material, ue.MaterialFactoryNew())
    if not mat or mat.get_path_name().split(".")[0] != path:
        raise RuntimeError(f"Cannot create {path}")
    edit = ue.MaterialEditingLibrary

    def node(name, **props):
        expr = edit.create_material_expression(mat, getattr(ue, "MaterialExpression" + name))
        for prop, value in props.items():
            expr.set_editor_property(prop, value)
        return expr

    def connect(src, dst, pin, output=""):
        if not edit.connect_material_expressions(src, output, dst, pin):
            raise RuntimeError(f"Cannot connect {path} {output} to {pin}")

    # The ground export spans 27.76 x 50.24 m with 11 x 11 repeats. Use the
    # same physical scale along both axes, independent of the area exported.
    ground = kind in ("Road", "Earth")
    projection = "return WorldCm.xy / %s.0;" if ground else """
        float2 dx = ddx(UV0), dy = ddy(UV0);
        float3 n = abs(cross(ddx(WorldCm), ddy(WorldCm)));
        if (dot(dx, dx) + dot(dy, dy) > 1e-14) return UV0;
        float2 planar = n.z >= max(n.x, n.y) ? WorldCm.xy :
                        (n.x >= n.y ? WorldCm.yz : WorldCm.xz);
        return planar / %s.0;
    """
    coords = node("Custom", description="Ground in cm" if ground else "UV0 or centimetre projection",
                  output_type=ue.CustomMaterialOutputType.CMOT_FLOAT2, code=projection % SCANS[kind][3])
    inputs = [] if ground else [("UV0", node("TextureCoordinate"))]
    for label, expr in inputs + [("WorldCm", node("WorldPosition"))]:
        edit.add_custom_input(coords, label)
        connect(expr, coords, label)
    samples = {}
    for channel, sampler in zip(CHANNELS, ("COLOR", "NORMAL", "MASKS")):
        sample = node("TextureSample", texture=textures[kind, channel],
                      sampler_type=getattr(ue.MaterialSamplerType, "SAMPLERTYPE_" + sampler))
        connect(coords, sample, "Coordinates")
        samples[channel] = sample
    color = node("Multiply")
    connect(samples["diff"], color, "A")
    connect(node("Constant3Vector", constant=ue.LinearColor(*tint, 1)), color, "B")
    scale = node("Multiply", const_b=high-low)
    connect(samples["rough"], scale, "A", "R")
    roughness = node("Add", const_b=low)
    connect(scale, roughness, "A")
    for prop, expr in (("BASE_COLOR", color), ("NORMAL", samples["nor_gl"]), ("ROUGHNESS", roughness)):
        if not edit.connect_material_property(expr, "", getattr(ue.MaterialProperty, "MP_" + prop)):
            raise RuntimeError(f"Cannot connect {path} to {prop}")
    edit.layout_material_expressions(mat)
    edit.recompile_material(mat)
    _save(mat, stamp)
    return mat


def build():
    """Build only Daily assets and report the verified sources, geometry and slots."""
    if "-run=pythonscript" not in ue.SystemLibrary.get_command_line().lower().split():
        raise RuntimeError("Use the PythonScript commandlet to create daily surfaces")
    sources = _originals()
    slots = {}
    for tag in TARGETS:
        mesh = ue.load_asset(f"{ORIGINAL}/StaticMeshes/{tag}")
        slots[tag] = {source.get_name(): index for _, index, source in _slots(mesh, tag)}
    textures = {}
    files = []
    for (kind, channel), (file, digest) in sources.items():
        texture = _texture(file, channel, digest)
        textures[kind, channel] = texture
        files.append({"source": str(file), "sha256": digest, "texture": texture.get_path_name(),
                      "channel": channel, "asset": "https://polyhaven.com/a/" + SCANS[kind][1]})
    materials = [_material(key, textures).get_path_name() for key in FINISHES]
    return {"textures": files, "materials": materials, "slots": slots}


def build_masters(kinds):
    """Create verified 8K sets alongside v1. No level or original mesh is saved."""
    from daily_masters import LIBRARY, verified_sets
    sources = verified_sets(kinds)
    report = {"textures": [], "materials": []}
    for kind in kinds:
        textures = {}
        for channel in CHANNELS:
            file, digest = sources[kind, channel]
            texture = _texture(file, channel, digest, LIBRARY)
            textures[kind, channel] = texture
            report["textures"].append(dict(kind=kind, channel=channel, sha256=digest,
                                           path=texture.get_path_name(), source=str(file)))
            ue.SystemLibrary.execute_console_command(None, "Editor.AsyncAssetCompilationFinishAll")
        for key, (surface, *_) in FINISHES.items():
            if surface == kind:
                material = _material(key, textures, LIBRARY)
                report["materials"].append(material.get_path_name())
        ue.SystemLibrary.execute_console_command(None, "Editor.AsyncAssetCompilationFinishAll")
    return report


def _replaceable(current, source, target, key, masters):
    if current in (source, target):
        return True
    # Dining saves the original Daily component bindings before Dusk is
    # derived from it. Only that exact parent finish may be upgraded.
    if current is None or FINISHES[key][0] not in masters:
        return False
    parent = _material_path(key)
    return current.get_path_name() == parent + "." + parent.rsplit("/", 1)[1]


def bind(actors, masters=()):
    """Apply only component overrides. Never save a level or write to a shared mesh."""
    report = {"status": "not_built", "actors": 0, "slots": 0, "assignments": []}
    # The editor -game process reads loose project assets. Avoid loading absent
    # packages or touching the editor registry in an interaction-only run.
    folder = Path(__file__).resolve().parents[1] / ROOT.removeprefix("/Game/")
    if not folder.is_dir() or not any(folder.glob("*.uasset")):
        return report
    targets = {}
    for actor in actors:
        tags = set(map(str, actor.get_editor_property("tags"))).intersection(TARGETS)
        if not tags:
            continue
        if len(tags) != 1 or next(iter(tags)) in targets:
            raise RuntimeError(f"Ambiguous daily surface actor tags {tags}")
        targets[tags.pop()] = actor
    if not targets:
        raise RuntimeError("No tagged daily surface actors")
    from daily_masters import LIBRARY
    if not set(masters) <= SCANS.keys():
        raise RuntimeError("Unexpected master material request")
    report["masters"] = list(masters)
    materials = {}
    for key in FINISHES:
        root = LIBRARY if FINISHES[key][0] in masters else ROOT
        path = _material_path(key, root)
        material = ue.load_asset(path)
        if not isinstance(material, ue.Material):
            raise RuntimeError(f"Missing daily material {path}")
        materials[key] = material
    pending = []
    for tag, actor in targets.items():
        component = actor.get_component_by_class(ue.StaticMeshComponent)
        if not component:
            raise RuntimeError(f"No static mesh component for {tag}")
        mesh = component.get_editor_property("static_mesh")
        for key, index, source in _slots(mesh, tag):
            if not _replaceable(component.get_material(index), source, materials[key], key, masters):
                raise RuntimeError(f"Preserving unrelated material override on {tag} slot {index}")
            pending.append((tag, component, key, index, source))
    for tag, component, key, index, source in pending:
        target = materials[key]
        component.set_material(index, target)
        if component.get_material(index) != target:
            raise RuntimeError(f"Material readback failed on {tag} slot {index}")
        report["assignments"].append({"actor": tag, "slot": index, "source": source.get_name(),
                                      "material": target.get_path_name(), "scan": SCANS[FINISHES[key][0]][1]})
    report.update(status="bound", actors=len(targets), slots=len(pending))
    return report
