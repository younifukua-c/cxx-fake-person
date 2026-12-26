"""Import tevy.dev's CC0 dairy cow. Only the estate builder places an actor."""
import math
import os
from pathlib import Path

import unreal as ue

DEST = "/Game/Pineveil/Manor/Livestock"
LABEL = "DairyCow"
SOURCE = "DairyCow.glb"
GRAZE_SECONDS = 151 / 30


def cow_assets():
    library = ue.EditorAssetLibrary
    if not library.does_directory_exist(DEST):
        return []
    return library.list_assets(DEST, recursive=True, include_folder=False)


def import_cow():
    """Only the initial import needs the unpacked GLB. Reuse the saved assets thereafter."""
    if not cow_assets():
        source = Path(os.environ["UE_PINEVEIL_OUTPUT"]).parent / "Sources" / SOURCE
        if not source.is_file():
            raise FileNotFoundError(source)
        task = ue.AssetImportTask()
        task.set_editor_property("filename", str(source))
        task.set_editor_property("destination_path", DEST)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", False)
        task.set_editor_property("save", True)
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        print("PINEVEIL cow imported", len(task.get_objects()))
    meshes, grazing = [], []
    for path in cow_assets():
        obj = ue.load_asset(path)
        if isinstance(obj, ue.SkeletalMesh):
            meshes.append(obj)
            print("PINEVEIL cow mesh", path, obj.get_bounds())
        elif isinstance(obj, ue.AnimSequence):
            print("PINEVEIL cow animation", path, obj.get_play_length())
            if "graze" in obj.get_name().lower():
                grazing.append(obj)
    if len(meshes) != 1 or len(grazing) != 1:
        raise RuntimeError("Expected one dairy cow mesh and one grazing take in " + DEST)
    mesh, clip = meshes[0], grazing[0]
    if not mesh.get_editor_property("skeleton") or mesh.get_editor_property("skeleton") != clip.get_editor_property("skeleton"):
        raise RuntimeError("The grazing take is not bound to the dairy cow skeleton")
    if abs(clip.get_play_length() - GRAZE_SECONDS) > 1.1 / 30:
        raise RuntimeError("The grazing take was truncated during import")
    slots = mesh.get_editor_property("materials")
    if not slots or any(not slot.get_editor_property("material_interface") for slot in slots):
        raise RuntimeError("Dairy cow is missing its coat material")
    print("PINEVEIL cow verified", mesh.get_name(), clip.get_name(), clip.get_play_length())
    return mesh, clip


def place_cow(location=(1899, 1202, -13), heading=(-.91, .415), scale=.94):
    """Place the grazing cow in the paddock. Coordinates are Unreal centimetres."""
    actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    if any(a.get_actor_label() == LABEL for a in actors.get_all_level_actors()):
        raise RuntimeError("Preserving existing actor " + LABEL)
    mesh, clip = import_cow()
    # The muzzle points along glTF +Z, which Interchange converts to Unreal +Y.
    yaw = math.degrees(math.atan2(heading[1], heading[0])) - 90
    actor = actors.spawn_actor_from_class(ue.SkeletalMeshActor, ue.Vector(*location), ue.Rotator(yaw=yaw))
    actor.set_actor_label(LABEL)
    actor.set_editor_property("tags", ["Pineveil", LABEL])
    actor.set_actor_scale3d(ue.Vector(scale, scale, scale))
    component = actor.get_component_by_class(ue.SkeletalMeshComponent)
    component.set_mobility(ue.ComponentMobility.MOVABLE)
    component.set_skeletal_mesh_asset(mesh)
    component.set_animation_mode(ue.AnimationMode.ANIMATION_SINGLE_NODE)
    component.override_animation_data(clip, True, True, 0.0, 1.0)
    return actor


if __name__ == "__main__":
    import_cow()
