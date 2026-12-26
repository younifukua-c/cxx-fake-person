"""Import the six-second carry/turn/drink take. Never edit a map on import."""
import json
import os
from pathlib import Path

import unreal as ue

DEST = "/Game/Pineveil/Manor/Family"
TAKE = Path(os.environ["UE_PINEVEIL_OUTPUT"])
LABEL = "Father_WalkAndDrink"


def family_assets():
    library = ue.EditorAssetLibrary
    if not library.does_directory_exist(DEST):
        return []
    return library.list_assets(DEST, recursive=True, include_folder=False)


def import_father():
    if not family_assets():
        task = ue.AssetImportTask()
        task.set_editor_property("filename", str(TAKE / "Father.glb"))
        task.set_editor_property("destination_path", DEST)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", False)
        task.set_editor_property("save", True)
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        print("PINEVEIL father imported", len(task.get_objects()))
    result = {}
    for path in family_assets():
        asset = ue.load_asset(path)
        if isinstance(asset, ue.SkeletalMesh):
            result["mesh"] = path
            print("PINEVEIL father mesh", path, asset.get_bounds())
        if isinstance(asset, ue.AnimSequence):
            result["animation"] = path
            result["duration"] = asset.get_play_length()
            print("PINEVEIL father animation", path, result["duration"])
    if "mesh" not in result or "animation" not in result:
        raise RuntimeError("No skeletal mesh / AnimSequence pair found in " + DEST)
    spec = json.loads((TAKE / "Father.json").read_text())
    if abs(result["duration"] - spec["duration"]) > 1.1 / spec["fps"]:
        raise RuntimeError("Imported action has a different duration")
    mesh, clip = ue.load_asset(result["mesh"]), ue.load_asset(result["animation"])
    if mesh.get_editor_property("skeleton") != clip.get_editor_property("skeleton"):
        raise RuntimeError("Father animation is bound to another skeleton")
    (TAKE / "father_assets.json").write_text(json.dumps(result, indent=2))
    print("PINEVEIL father verified", result)
    return mesh, clip, spec


def place_father():
    """Called by the map owner only. A one-shot avoids looping the root to the start."""
    mesh, clip, spec = import_father()
    actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    if any(a.get_actor_label() == LABEL for a in actors.get_all_level_actors()):
        raise RuntimeError("Preserving existing performance " + LABEL)
    actor = actors.spawn_actor_from_class(ue.SkeletalMeshActor, ue.Vector(*spec["start"]), ue.Rotator())
    actor.set_actor_label(LABEL)
    actor.set_editor_property("tags", ["Pineveil", LABEL])
    component = actor.get_component_by_class(ue.SkeletalMeshComponent)
    component.set_mobility(ue.ComponentMobility.MOVABLE)
    component.set_skeletal_mesh_asset(mesh)
    component.set_animation_mode(ue.AnimationMode.ANIMATION_SINGLE_NODE)
    component.override_animation_data(clip, False, True, 0.0, 1.0)
    return actor


if __name__ == "__main__":
    import_father()
