"""Assemble one existing subject locally. Check mode never builds or saves."""
import json
from pathlib import Path
import shlex
import sys

import unreal as ue

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_household import cast, system, verified_subject
from subject_catalog import LOOK, folder as destination, role_arg
from subject_wardrobe import paths, project_items, wear_for_build

lib = ue.EditorAssetLibrary


def options(command):
    args = [arg.strip('"') for arg in shlex.split(command, posix=False)]
    for arg in args:
        if arg.lower().startswith("-pineveilcheck") and arg != "-PineveilCheckOnly":
            raise ValueError("Use -PineveilCheckOnly without a value")
        if arg.lower().startswith("-pineveilpipeline") and not arg.startswith("-PineveilPipeline="):
            raise ValueError("Use -PineveilPipeline=Cinematic or Optimized")

    def value(flag, fallback=None):
        values = [arg[len(flag):] for arg in args if arg.startswith(flag)]
        if len(values) > 1:
            raise ValueError("Duplicate " + flag)
        return values[0] if values else fallback

    role = role_arg(command)
    if role not in cast or role not in LOOK:
        raise ValueError("Use one -PineveilRole from household.json")
    # Preserve the existing Cine command. The PC path is explicit and
    # cannot replace a Cine study, a source MetaHuman or a running actor.
    pipeline = value("-PineveilPipeline=", "Cinematic")
    if pipeline not in ("Cinematic", "Optimized"):
        raise ValueError("Unknown assembly pipeline")
    return role, pipeline, "-PineveilCheckOnly" in args


def inspect_output(folder):
    """Report the actor and skeletons, not auxiliary animation blueprints."""
    actors, meshes = [], {}
    for path in lib.list_assets(folder, recursive=True, include_folder=False):
        kind = str(lib.find_asset_data(path).asset_class_path.asset_name)
        if kind == "Blueprint":
            bp = lib.load_blueprint_class(path)
            if bp and isinstance(ue.get_default_object(bp), ue.Actor):
                actors.append(path)
        elif kind == "SkeletalMesh":
            mesh = lib.load_asset(path)
            skeleton = mesh.get_editor_property("skeleton") if mesh else None
            if not skeleton:
                raise RuntimeError("Unbound skeletal mesh " + path)
            meshes[path] = skeleton.get_path_name()
    if not actors or not meshes:
        raise RuntimeError("Assembly has no actor or bound meshes: " + folder)
    return dict(actors=actors, meshes=meshes)


def assemble(role, pipeline, check_only):
    base = "/Game/Pineveil/" + pipeline
    folder = destination(role, pipeline)
    existing = lib.does_directory_exist(folder) and bool(
        lib.list_assets(folder, recursive=True, include_folder=False))
    if existing and not check_only:
        raise RuntimeError("Preserving existing assembly " + folder)
    with verified_subject(role) as (model, profile):
        fitted = project_items(role, profile["body"]) if pipeline == "Optimized" else {}
        slots = {str(d.selection.slot_name)
                 for d in model.internal_collection.default_instance.get_slot_selection_data()}
        required = set(LOOK[role][4]) | {"Character"}
        if not (fitted and "SkeletalMesh" in slots):
            required.add("Outfits")
        ready = system.can_build_meta_human(model, not check_only)
        report = dict(role=role, source=profile["asset"], body=profile["body"], shape=profile["shape"], pipeline=pipeline,
                      high_res=model.has_high_resolution_textures, can_build=ready,
                      wardrobe=lib.get_metadata_tag(model, "PineveilWardrobe") == "1",
                      slots=sorted(slots), missing=sorted(required - slots), destination=folder,
                      sized_garments=cast[role]["wardrobe_items"] if fitted else {},
                      requested_items=paths(fitted), check_only=check_only, existing=existing)
        ue.log("PINEVEIL subject " + json.dumps(report))
        if not (ready and report["high_res"] and report["wardrobe"]) or report["missing"]:
            raise RuntimeError("Subject not ready for local assembly: " + role)
        if not check_only:
            settings = ue.MetaHumanCharacterEditorBuildParameters()
            if pipeline == "Optimized":
                settings.pipeline_type = ue.MetaHumanDefaultPipelineType.OPTIMIZED
                settings.pipeline_quality = ue.MetaHumanQualityLevel.HIGH
            else:
                settings.pipeline_type = ue.MetaHumanDefaultPipelineType.CINEMATIC
            settings.absolute_build_path = base
            settings.common_folder_path = base + "/Common"
            with wear_for_build(model, fitted):
                system.build_meta_human(model, settings)
        if existing or not check_only:
            report.update(inspect_output(folder))
            ue.log("PINEVEIL assembly " + json.dumps(report))
        return report


if __name__ == "__main__":
    assemble(*options(ue.SystemLibrary.get_command_line()))
