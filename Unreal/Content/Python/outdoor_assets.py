"""Isolated UE commandlet. Never open a level or change the approved dry finish."""
import json
import os
import sys
from pathlib import Path
import traceback

import unreal as ue
from daily_surfaces import _owned, _save

OUT = Path(os.environ["PINEVEIL_CHECK_DIR"])
CREATE = os.environ["PINEVEIL_OUTDOOR_MODE"] == "Assets"
ROOT = "/Game/Pineveil/Outdoors"
MASTERS = "/Game/Pineveil/Daily/Masters8K"
FLOCK = ROOT + "/Poultry"
EDIT = ue.MaterialEditingLibrary
LIB = ue.EditorAssetLibrary
WETNESS = "SurfaceWetness"
WET_SCALES = (.70, .42)


def verify_maps(material, maps):
    if CREATE:
        return  # Only count dependencies read back from saved packages.
    options = ue.AssetRegistryDependencyOptions()
    options.set_editor_property("include_hard_package_references", True)
    options.set_editor_property("include_soft_package_references", False)
    registry = ue.AssetRegistryHelpers.get_asset_registry()
    package = material.get_path_name().split(".")[0]
    paths = {str(p) for p in registry.get_dependencies(package, options) or []}
    missing = {tex.get_path_name().split(".")[0] for tex in maps} - paths
    if missing:
        raise RuntimeError(f"{package} missing texture references {missing}")


def film_graph(mat, dry, channels):
    """Read back both branches and their shared control, without rendering."""
    def inputs(node):
        return EDIT.get_inputs_for_material_expression(mat, node)

    parameter = None
    slopes = []
    for pin, factor in zip(channels, WET_SCALES):
        layer = EDIT.get_material_property_input_node(mat, pin)
        if not isinstance(layer, ue.MaterialExpressionMultiply):
            raise RuntimeError("Missing wet multiply on " + str(pin))
        original, mix = inputs(layer)
        reference = EDIT.get_material_property_input_node(dry, pin)
        if not original or not reference or original.get_class() != reference.get_class():
            raise RuntimeError("Dry branch changed on " + str(pin))
        if not isinstance(mix, ue.MaterialExpressionLinearInterpolate):
            raise RuntimeError("Missing wet interpolation on " + str(pin))
        a, b, alpha = inputs(mix)
        if a or b or not isinstance(alpha, ue.MaterialExpressionScalarParameter):
            raise RuntimeError("Unexpected wet inputs on " + str(pin))
        if (str(alpha.get_editor_property("parameter_name")) != WETNESS or
                alpha.get_editor_property("default_value") != 0 or (parameter and parameter != alpha)):
            raise RuntimeError("Wetness parameter must be shared and dry by default")
        parameter = alpha
        wet = mix.get_editor_property("const_b")
        if mix.get_editor_property("const_a") != 1 or abs(wet - factor) > .00001:
            raise RuntimeError("Unexpected rain response on " + str(pin))
        slopes.append(wet)
    normal = EDIT.get_material_property_input_node(mat, channels[-1])
    base_normal = EDIT.get_material_property_input_node(dry, channels[-1])
    if not base_normal or normal.get_class() != base_normal.get_class():
        raise RuntimeError("Rain must preserve the normal branch")
    pending, seen = [normal], set()
    while pending:
        node = pending.pop()
        if node.get_path_name() in seen:
            continue
        if node == parameter:
            raise RuntimeError("Wetness unexpectedly drives the normal")
        seen.add(node.get_path_name())
        pending.extend(item for item in inputs(node) if item)
    return {"wetColorMultiplier": slopes[0], "wetRoughnessMultiplier": slopes[1],
            "normalUsesWetness": False}


def soil():
    source = MASTERS + "/M_Earth_0"
    path = ROOT + "/M_Litter"
    stamp = "PBR1:Earth_0:rain-film-1"
    dry = ue.load_asset(source)
    if not isinstance(dry, ue.Material):
        raise ValueError(source)
    prop = ue.MaterialProperty
    channels = (prop.MP_BASE_COLOR, prop.MP_ROUGHNESS, prop.MP_NORMAL)
    mat = _owned(path, ue.Material, stamp)
    if not mat and CREATE:
        mat = ue.AssetToolsHelpers.get_asset_tools().duplicate_asset("M_Litter", ROOT, dry)
        if not mat or mat.get_path_name().split(".")[0] != path:
            raise RuntimeError("Cannot isolate the dry master")
        wet = EDIT.create_material_expression(mat, ue.MaterialExpressionScalarParameter)
        wet.set_editor_property("parameter_name", WETNESS)
        wet.set_editor_property("default_value", 0.0)
        for pin, factor in zip(channels, WET_SCALES):
            original = EDIT.get_material_property_input_node(mat, pin)
            scale = EDIT.create_material_expression(mat, ue.MaterialExpressionLinearInterpolate)
            scale.set_editor_property("const_a", 1.0)
            scale.set_editor_property("const_b", factor)
            layer = EDIT.create_material_expression(mat, ue.MaterialExpressionMultiply)
            for src, dst, name in ((wet, scale, "Alpha"), (original, layer, "A"), (scale, layer, "B")):
                if not EDIT.connect_material_expressions(src, "", dst, name):
                    raise RuntimeError("Incomplete film on " + str(pin))
            if not EDIT.connect_material_property(layer, "", pin):
                raise RuntimeError("Missing film output " + str(pin))
        EDIT.layout_material_expressions(mat)
        # NullRHI verifies the serialized graph. Shader compilation is a
        # separate rendered build check, never implied by this package.
        _save(mat, stamp)
    if not mat or not all(EDIT.get_material_property_input_node(mat, p) for p in channels):
        raise RuntimeError("Surface not installed")
    if WETNESS not in map(str, EDIT.get_scalar_parameter_names(mat)):
        raise RuntimeError("Missing rain control")
    found, maps = {}, []
    for channel in ("diff", "rough", "nor_gl"):
        tex = ue.load_asset(f"{MASTERS}/forest_floor_{channel}_8k")
        maps.append(tex)
        if (tex.get_editor_property("srgb") != (channel == "diff") or
                tex.get_editor_property("flip_green_channel") != (channel == "nor_gl")):
            raise RuntimeError("Incorrect texture settings " + channel)
        found[channel] = [tex.blueprint_get_size_x(), tex.blueprint_get_size_y()]
        if found[channel] != [8192, 8192]:
            raise RuntimeError(str(found))
    verify_maps(mat, maps)
    verify_maps(dry, maps)
    return {"material": path, "input": WETNESS, "textureSizes": found,
            "graph": film_graph(mat, dry, channels)}


def birds():
    spec = json.loads((OUT / "hen.json").read_text())
    if not LIB.does_directory_exist(FLOCK) and CREATE:
        task = ue.AssetImportTask()
        for key, value in dict(filename=str(OUT / "FarmHen.glb"), destination_path=FLOCK,
                               automated=True, replace_existing=False, save=True).items():
            task.set_editor_property(key, value)
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    objects = [ue.load_asset(p) for p in LIB.list_assets(FLOCK, recursive=True, include_folder=False)]
    meshes = [obj for obj in objects if isinstance(obj, ue.SkeletalMesh)]
    textures = [obj for obj in objects if isinstance(obj, ue.Texture2D)]
    clips = [obj for obj in objects if isinstance(obj, ue.AnimSequence)]
    if len(meshes) != 1 or len(clips) != len(spec["contacts"]) or len(textures) != 3:
        raise RuntimeError("Unexpected import " + str([a.get_name() for a in objects]))
    mesh = meshes[0]
    skeleton = mesh.get_editor_property("skeleton")
    slots = mesh.get_editor_property("materials")
    if not skeleton or len(slots) != 1 or not slots[0].get_editor_property("material_interface"):
        raise RuntimeError("Incomplete hen binding")
    feathers = slots[0].get_editor_property("material_interface")
    verify_maps(feathers, textures)
    finish = {"material": feathers.get_path_name(), "type": feathers.get_class().get_name()}
    for tex in textures:
        name = tex.get_name()
        srgb = tex.get_editor_property("srgb")
        codec = tex.get_editor_property("compression_settings")
        finish[name] = {"srgb": srgb, "compression": str(codec),
                        "flipGreen": tex.get_editor_property("flip_green_channel")}
        if srgb != (name == "diffuse") or (codec == ue.TextureCompressionSettings.TC_NORMALMAP) != (name == "normal"):
            raise RuntimeError(f"Review feather channels: {finish}")
    if isinstance(feathers, ue.MaterialInstanceConstant):
        finish["metal"] = {str(k): EDIT.get_material_instance_scalar_parameter_value(feathers, k)
                           for k in EDIT.get_scalar_parameter_names(feathers) if "metal" in str(k).lower()}
    box = mesh.get_bounds()
    size = box.box_extent.z * 2
    base = box.origin.z - box.box_extent.z
    if abs(size - spec["heightCm"]) > .05 or abs(base) > .05:
        raise RuntimeError(f"Hen mesh height {size} cm, feet at {base} cm")
    for name, take in spec["contacts"].items():
        clip, = [c for c in clips if c.get_name().endswith(name)]
        if (clip.get_editor_property("skeleton") != skeleton or
                abs(clip.get_play_length() - take["seconds"]) > .034):
            raise RuntimeError("Mismatched clip " + name)
        take["ueSeconds"] = clip.get_play_length()
        pose = ue.AnimPoseExtensions.get_anim_pose_at_time(
            clip, take.get("contact", 1.3), ue.AnimPoseEvaluationOptions())
        space = ue.AnimPoseSpaces.WORLD
        names = {str(n) for n in pose.get_bone_names()}
        if not {"Breast", "Neck", "Bill", "Leftfoot", "Rightfoot"}.issubset(names):
            raise RuntimeError(f"Skeleton changed: {names}")
        for foot in ("Leftfoot", "Rightfoot"):
            if abs(pose.get_bone_pose(foot, space).translation.z) > .1:
                raise RuntimeError(f"Unplanted {foot} at {name} contact")
        rest = pose.get_ref_bone_pose("Bill", space).translation.z
        take["billJointDropCm"] = rest - pose.get_bone_pose("Bill", space).translation.z
        if take["billJointDropCm"] < (12 if name != "Roost" else 2):
            raise RuntimeError(f"Motion lost in {name}: {take}")
    maps = {o.get_name(): [o.blueprint_get_size_x(), o.blueprint_get_size_y()] for o in textures}
    if any(dim != [2048, 2048] for dim in maps.values()):
        raise RuntimeError(str(maps))
    return {"mesh": mesh.get_path_name(), "feetCm": base, "heightCm": size,
            "textures": maps, "finish": finish, "clips": spec["contacts"]}


if "-run=pythonscript" not in ue.SystemLibrary.get_command_line().lower().split():
    raise RuntimeError("Only the isolated Python commandlet may access outdoor assets")
report = {"ok": False, "createdIfAbsent": CREATE, "rendered": False}
try:
    if os.environ.get("PINEVEIL_GRASS_SOURCES") == "1":
        sys.path.insert(0,str(Path(__file__).resolve().parents[3] / "tools"))
        from n01_grass_fit import verified_sources
        report["grass"] = verified_sources()
    report["hen"] = birds()
    report["soil"] = soil()
    if os.environ.get("PINEVEIL_CULTIVATED_SOIL") == "1":
        from n01_soil_master import cultivated_soil
        report["cultivatedSoil"] = cultivated_soil(film_graph, verify_maps)
    report["ok"] = True
except Exception:
    report["error"] = traceback.format_exc()
    ue.log_warning(report["error"])
finally:
    (OUT / "outdoor.json").write_text(json.dumps(report, indent=2), encoding="utf8")
