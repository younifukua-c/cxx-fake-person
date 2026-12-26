"""Add a distant lighting probe to the derived level. No backdrop or image plane."""
import hashlib
from pathlib import Path

import unreal as ue
from daily_space import STANDARD

SOURCE = Path("E:/temp/Pineveil/VisualSystem/Sources") / (STANDARD["lighting"]["sky"]+"_1k.hdr")
DIGEST = "38a1fb0e3c3a8f36516107a9b6ca4d25b8ddf9196748607a68c5c06e234852da"
DEST = "/Game/Pineveil/Daily/Sky"
LEVEL = STANDARD["approved"]["map"]


def build():
    lib = ue.EditorAssetLibrary
    api = ue.EditorLoadingAndSavingUtils
    editor = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    if not lib.does_asset_exist(DEST+"/"+SOURCE.stem):
        if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != DIGEST:
            raise RuntimeError("Unverified environment map")
        task = ue.AssetImportTask()
        task.set_editor_property("filename", str(SOURCE))
        task.set_editor_property("destination_path", DEST)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", False)
        task.set_editor_property("save", True)
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    cube = ue.load_asset(DEST+"/"+SOURCE.stem)
    if not isinstance(cube, ue.TextureCube):
        raise RuntimeError("Missing HDR cube: "+str(cube))
    prior = lib.does_asset_exist(LEVEL)
    world = api.load_map(LEVEL if prior else "/Game/Pineveil/Daily/Dining")
    if not world:
        raise RuntimeError("Cannot load study")
    if not prior:
        sky = editor.spawn_actor_from_class(ue.SkyLight, ue.Vector(640, 820, 350), ue.Rotator())
        sky.set_actor_label("AutumnSky")
        sky.set_editor_property("tags", ["Pineveil", "AutumnSky"])
        light = sky.get_component_by_class(ue.SkyLightComponent)
        light.set_mobility(ue.ComponentMobility.MOVABLE)
        light.set_editor_property("source_type", ue.SkyLightSourceType.SLS_SPECIFIED_CUBEMAP)
        light.set_editor_property("lower_hemisphere_is_black", False)
        light.set_cubemap(cube)
        light.set_intensity(STANDARD["lighting"]["skyIntensity"])
        if lib.does_asset_exist(LEVEL) or not api.save_map(world, LEVEL):
            raise RuntimeError("Cannot create "+LEVEL)
    sky, = [a for a in editor.get_all_level_actors() if a.actor_has_tag("AutumnSky")]
    if sky.get_component_by_class(ue.SkyLightComponent).get_editor_property("cubemap") != cube:
        raise RuntimeError("Sky texture did not bind")
    return dict(asset=cube.get_path_name(), sha256=DIGEST, level=LEVEL)
