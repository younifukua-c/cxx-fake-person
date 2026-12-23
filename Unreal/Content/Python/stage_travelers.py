"""Run manually in the Unreal Editor after both MetaHumans are assembled."""

import unreal as ue


TRAVELERS = (
    ("Lin", "/Game/MetaHumans/Lin/BP_Lin", -85, 154),
    ("Gu", "/Game/MetaHumans/Gu/BP_Gu", 85, 167),
)
LEVEL = "/Game/Maps/TravelerStudy"


def create_study():
    assets = ue.EditorAssetLibrary
    if assets.does_asset_exist(LEVEL):
        raise RuntimeError(f"Existing level left untouched: {LEVEL}")
    missing = [path for _, path, _, _ in TRAVELERS if not assets.does_asset_exist(path)]
    if missing:
        raise RuntimeError("Missing assembled character blueprints: " + ", ".join(missing))
    models = [assets.load_blueprint_class(path) for _, path, _, _ in TRAVELERS]
    if not all(models):
        raise RuntimeError("Both travelers must be valid Blueprint classes.")
    save = ue.EditorLoadingAndSavingUtils
    if save.get_dirty_map_packages() or save.get_dirty_content_packages():
        raise RuntimeError("Save any open edits before creating the study level.")
    levels = ue.get_editor_subsystem(ue.LevelEditorSubsystem)
    actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    if not levels.new_level(LEVEL):
        raise RuntimeError(f"Cannot create {LEVEL}")

    def spawn(kind, name, point, yaw=0):
        obj = actors.spawn_actor_from_class(kind, ue.Vector(*point), ue.Rotator(yaw=yaw))
        if not obj:
            raise RuntimeError(f"Could not spawn {name}")
        obj.set_actor_label(name)
        return obj

    for (name, _, lateral, eye), model in zip(TRAVELERS, models):
        spawn(model, name, (0, lateral, 0))
        outside = -1 if lateral < 0 else 1
        for shot, point, angle, fov in [
            ("Face", (90, lateral, eye), 180, 31),
            ("Profile", (112, lateral + outside * 112, eye), -135 * outside, 34),
            ("Hands", (110, lateral, 84), 180, 46),
            ("Back", (-175, lateral, 116), 0, 50),
        ]:
            camera = spawn(ue.CameraActor, f"{name}_{shot}", point, angle)
            camera.get_component_by_class(ue.CameraComponent).set_field_of_view(fov)
    for name, position, intensity, temperature in [
        ("Key", (170, -165, 235), 2600, 4300),
        ("Fill", (180, 175, 190), 1900, 5600),
        ("Rim", (-140, 0, 215), 2200, 7500),
    ]:
        light = spawn(ue.PointLight, name, position).get_component_by_class(ue.PointLightComponent)
        light.set_mobility(ue.ComponentMobility.MOVABLE)
        light.set_intensity(intensity)
        light.set_editor_property("use_temperature", True)
        light.set_temperature(temperature)
    if not levels.save_current_level():
        raise RuntimeError("Study level could not be saved.")


if __name__ == "__main__":
    create_study()
