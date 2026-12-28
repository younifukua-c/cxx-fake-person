"""Make a playable free camera copy. Never save back over the artist's map."""
import json
import os
import hashlib
from pathlib import Path

import unreal as ue

SOURCE = "/Game/Pineveil/Manor/Manor"
PREVIEW = "/Game/Pineveil/Preview/Walk"
root = Path(os.environ["UE_PINEVEIL_OUTPUT"])


def load_take():
    proof = root / "Table.verified"
    if not proof.is_file() or proof.read_text().strip() != hashlib.sha256((root / "Table.glb").read_bytes()).hexdigest():
        raise RuntimeError("Run tools/estate-father-check.mjs --table before importing this take")
    dest = "/Game/Pineveil/Preview/Table_" + proof.read_text().strip()[:12]
    if not ue.EditorAssetLibrary.does_directory_exist(dest):
        task = ue.AssetImportTask()
        task.set_editor_property("filename", str(root / "Table.glb"))
        task.set_editor_property("destination_path", dest)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", False)
        task.set_editor_property("save", True)
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    assets = [ue.load_asset(p) for p in ue.EditorAssetLibrary.list_assets(dest)]
    mesh, = [a for a in assets if isinstance(a, ue.SkeletalMesh)]
    clip, = [a for a in assets if isinstance(a, ue.AnimSequence)]
    spec = json.loads((root / "Table.json").read_text())
    if mesh.get_editor_property("skeleton") != clip.get_editor_property("skeleton"):
        raise RuntimeError("Skeleton mismatch")
    if abs(clip.get_play_length() - spec["duration"]) > 1.1 / spec["fps"]:
        raise RuntimeError("Wrong table animation")
    return mesh, clip, spec


def install_take(actor, mesh, clip, spec):
    part = actor.skeletal_mesh_component
    part.set_skeletal_mesh_asset(mesh)
    part.set_animation_mode(ue.AnimationMode.ANIMATION_SINGLE_NODE)
    part.override_animation_data(clip, False, True, 0.0, 1.0)
    actor.set_actor_location(ue.Vector(*spec["start"]), False, True)
    actor.set_actor_scale3d(ue.Vector(*[spec["scale"]] * 3))
    actor.set_actor_label("Father_Table")
    actor.set_editor_property("tags", ["Pineveil", "Father_Table"])
    print("PREVIEW clip", clip.get_path_name(), clip.get_play_length(), spec["start"])


def practical(name, position, tint, intensity, radius, shadow):
    source = sub.spawn_actor_from_class(ue.PointLight, position, ue.Rotator())
    source.set_actor_label(name)
    source.set_editor_property("tags", ["Pineveil", name])
    light = source.get_component_by_class(ue.PointLightComponent)
    light.set_mobility(ue.ComponentMobility.MOVABLE)
    light.set_light_color(ue.LinearColor(*tint))
    light.set_intensity_units(ue.LightUnits.CANDELAS)
    light.set_intensity(intensity)
    light.set_attenuation_radius(radius)
    light.set_source_radius(24.0)
    light.set_cast_shadows(shadow)


api = ue.EditorLoadingAndSavingUtils
sub = ue.get_editor_subsystem(ue.EditorActorSubsystem)
if ue.EditorAssetLibrary.does_asset_exist(PREVIEW):
    raise RuntimeError("Existing preview preserved: " + PREVIEW)
# Finish Interchange before asking the engine to load all 84 manor meshes.
take = load_take()
ue.SystemLibrary.execute_console_command(None, "Editor.AsyncAssetCompilationFinishAll")
world = api.load_map(SOURCE)
if not world:
    raise RuntimeError("Missing " + SOURCE)
actors = sub.get_all_level_actors()
starts = [a for a in actors if isinstance(a, ue.PlayerStart)]
cameras = [a for a in actors if isinstance(a, ue.CameraActor)]
meshes = [a for a in actors if isinstance(a, ue.StaticMeshActor)]
if len(starts) != 1 or len(cameras) < 10 or len(meshes) < 84:
    raise RuntimeError("Unexpected source layout")
for a in cameras:
    a.set_editor_property("auto_activate_for_player", ue.AutoReceiveInput.DISABLED)
start = starts[0]
father, = [a for a in actors if a.get_actor_label() == "Father_WalkAndDrink"]
install_take(father, *take)
from daily_fixtures import hook
dining, = [a for a in meshes if "dining" in map(str, a.tags)]
practical("Dining pendant", hook(dining), (1.0, .68, .4), 8.8, 256, True)
practical("Window return", ue.Vector(851, 656, 164), (.52, .69, 1.0), 2.1, 195, False)
eye = ue.Vector(640, 800, 305)
focus = ue.Vector(782, 610, 85)
start.set_actor_location_and_rotation(eye, ue.MathLibrary.find_look_at_rotation(eye, focus), False, True)
if not api.save_map(world, PREVIEW):
    raise RuntimeError("Failed to save " + PREVIEW)
print("PREVIEW created", PREVIEW, len(meshes), "meshes", len(cameras), "manual views", eye)
