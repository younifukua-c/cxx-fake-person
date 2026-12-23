"""Assemble one verified MetaHuman per process. Does not touch game data."""
from pathlib import Path
import json
import unreal as ue

system = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
lib = ue.EditorAssetLibrary
saved = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
specs = json.loads((saved / "HouseholdReport.json").read_text(encoding="utf8"))
role = ue.SystemLibrary.get_command_line().split("-PineveilRole=")[-1].split()[0]
if role not in ("ranger", "father", "mother"):
    raise RuntimeError("Use -PineveilRole=ranger, father or mother")
model = ue.load_asset(specs[role]["asset"])
if not model or lib.get_metadata_tag(model, "PineveilStory") != role:
    raise RuntimeError("Invalid subject")
dest = "/Game/Pineveil/Cinematic/" + model.get_name()
if lib.does_directory_exist(dest) and lib.list_assets(dest, recursive=True, include_folder=False):
    raise RuntimeError("Preserving existing assembly for " + role)
if not system.try_add_object_to_edit(model):
    raise RuntimeError("Unable to open " + role)
try:
    if not model.has_high_resolution_textures or not system.can_build_meta_human(model, True):
        raise RuntimeError("Missing face rig or texture sources")
    settings = ue.MetaHumanCharacterEditorBuildParameters()
    settings.pipeline_type = ue.MetaHumanDefaultPipelineType.CINEMATIC
    settings.absolute_build_path = "/Game/Pineveil/Cinematic"
    settings.common_folder_path = "/Game/Pineveil/Cinematic/Common"
    ue.log("PINEVEIL assembling Cine " + role)
    system.build_meta_human(model, settings)
    items = lib.list_assets(dest, recursive=True, include_folder=False)
    blueprints = [p for p in items if p.split("/")[-1].startswith("BP_")]
    if not blueprints:
        raise RuntimeError("No generated actor for " + role)
    for path in blueprints:
        if not lib.load_blueprint_class(path):
            raise RuntimeError("Cannot load " + path)
    ue.log(f"PINEVEIL verified {len(items)} assets, actor {blueprints}")
finally:
    system.remove_object_to_edit(model)
