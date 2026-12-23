"""Construct local editable MetaHuman studies in UE 5.9. No cloud requests."""
import json
from pathlib import Path
import unreal as ue

ROOT = "/Game/Pineveil/People"
CONTENT = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_content_dir()))
CAST = json.loads((CONTENT / "Python" / "household.json").read_text(encoding="utf8"))
# Frontal axes of the editor's 79-point neutral head are X lateral, Y forward,
# Z up. Each pair moves symmetrically. Art direction values are in millimeters.
REGIONS = {
    "jaw": (1, 2, 28, 29, 43, 63), "chin": (3, 30, 62),
    "cheek": (11, 17, 23, 66, 70, 74), "brow": (10, 24, 26, 59, 77),
    "temple": (0, 25, 27, 71, 75, 78), "eyes": (18, 19, 20, 22, 33, 35, 36, 37, 44, 51, 52, 53),
    "bridge": (6, 40, 57), "nose": (64, 65), "ala": (45, 67),
    "lip": (4, 5, 9, 16, 31, 34, 47, 49, 50), "corner": (32, 48), "ear": (38, 39, 54, 56)
}


def fit_body(system, model, spec):
    # Materialize the Python structs. Iterating the native array directly
    # gives transient objects whose edited values never reach the solver.
    constraints = list(system.get_body_constraints(model))
    targets = dict(spec["body"])
    for dim in constraints:
        if str(dim.name) in targets:
            value = targets.pop(str(dim.name))
            if not dim.min_measurement <= value <= dim.max_measurement:
                raise ValueError(f"{dim.name} outside rig limits: {value}")
            dim.target_measurement = value
            dim.is_active = True
    if targets:
        raise ValueError(f"Unknown measurements: {targets}")
    system.set_body_constraints(model, constraints)
    system.commit_body_state(model)
    measurements = {str(v.name):v.target_measurement for v in system.get_body_constraints(model)}
    ue.log("PINEVEIL solver " + str({k:measurements[k] for k in spec["body"]}))
    if abs(measurements["Height"] - spec["body"]["Height"]) > 1.0:
        raise RuntimeError("Body solver did not apply the requested height")


def fit_face(system, model, spec):
    points = system.get_face_landmarks(model)
    if len(points) != 79 or points[64].y <= points[6].y or points[1].x >= 0:
        raise RuntimeError("Unknown landmark topology; review before sculpting")
    indices, moves = [], []
    for name, group in REGIONS.items():
        x, y, z = spec["face"][name]
        for i in group:
            direction = 0 if abs(points[i].x) < .1 else (1 if points[i].x > 0 else -1)
            indices.append(i)
            moves.append(ue.Vector(x * direction / 10, y / 10, z / 10))
    system.translate_face_landmarks(model, indices, moves)
    system.commit_face_state(model)
    updated = system.get_face_landmarks(model)
    if max(abs(a.x-b.x)+abs(a.y-b.y)+abs(a.z-b.z) for a,b in zip(points, updated)) < .025:
        raise RuntimeError("Head did not change after editing")


def main():
    system = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
    catalog = ue.EditorAssetLibrary
    tools = ue.AssetToolsHelpers.get_asset_tools()
    for story, spec in CAST.items():
        path = ROOT + "/" + spec["asset"]
        if catalog.does_asset_exist(path):
            ue.log("PINEVEIL preserved " + path)
            continue
        factory = ue.new_object(type=ue.MetaHumanCharacterFactoryNew)
        model = tools.create_asset(spec["asset"], ROOT, ue.MetaHumanCharacter, factory)
        if not model or not system.try_add_object_to_edit(model):
            raise RuntimeError("Could not edit " + path)
        try:
            fit_body(system, model, spec)
            fit_face(system, model, spec)
            catalog.set_metadata_tag(model, "PineveilStory", story)
        finally:
            system.remove_object_to_edit(model)
        if not catalog.save_loaded_asset(model, only_if_is_dirty=False):
            raise RuntimeError("Could not save " + path)
        ue.log("PINEVEIL saved " + path)


if __name__ == "__main__":
    main()
