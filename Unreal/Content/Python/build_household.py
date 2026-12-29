"""Construct local editable MetaHuman studies in UE 5.9. No cloud requests."""
import math
from pathlib import Path
import sys
import unreal as ue

sys.path.insert(0, str(Path(__file__).resolve().parent))
from subject_catalog import ROOT, body_targets, preset, selected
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
        # A derived preset may carry pinned editor measurements of its own.
        if spec.get("sculpt_from_preset"):
            dim.is_active = False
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


def fit_face(system, model, spec):
    points = system.get_face_landmarks(model)
    if len(points) != 79 or points[64].y <= points[6].y or points[1].x >= 0:
        raise RuntimeError("Unknown landmark topology; review before sculpting")
    before = [(p.x, p.y, p.z) for p in points]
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
    deltas = [abs(x-p.x)+abs(y-p.y)+abs(z-p.z) for (x, y, z), p in zip(before, updated)]
    if len(updated) != len(before) or not all(map(math.isfinite, deltas)) or max(deltas) < .025:
        raise RuntimeError("Head did not change after editing")


def create_subject(tools, story, spec):
    """Keep the installed preset immutable. Derive a new, editable head and body."""
    name = spec["asset"]
    if not spec.get("sculpt_from_preset"):
        factory = ue.new_object(type=ue.MetaHumanCharacterFactoryNew)
        return tools.create_asset(name, ROOT, ue.MetaHumanCharacter, factory)
    path = preset(story, sculpt=True)
    base = ue.EditorAssetLibrary.load_asset(path)
    if not isinstance(base, ue.MetaHumanCharacter) or base.get_path_name().split(".")[0] != path:
        raise RuntimeError("Missing original editor preset " + path)
    # Duplicating the character preserves its fitted face state, not just the eye
    # and skin settings. Never use another story character as a fallback.
    model = tools.duplicate_asset(name, ROOT, base)
    if (not isinstance(model, ue.MetaHumanCharacter) or model == base
            or model.get_path_name().split(".")[0] != ROOT + "/" + name
            or not model.internal_collection or model.internal_collection == base.internal_collection
            or model.internal_collection.default_instance == base.internal_collection.default_instance):
        raise RuntimeError("Expected an independent character and wardrobe for " + name)
    ue.EditorAssetLibrary.set_metadata_tag(model, "PineveilSculptBase", path)
    return model


def main():
    system = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
    catalog = ue.EditorAssetLibrary
    tools = ue.AssetToolsHelpers.get_asset_tools()
    for story, spec in selected(ue.SystemLibrary.get_command_line()).items():
        path = ROOT + "/" + spec["asset"]
        if catalog.does_asset_exist(path):
            existing = catalog.load_asset(path)
            if not isinstance(existing, ue.MetaHumanCharacter) or catalog.get_metadata_tag(existing, "PineveilStory") != story:
                raise RuntimeError("Conflicting asset at " + path)
            ue.log("PINEVEIL preserved " + path)
            continue
        model = create_subject(tools, story, spec)
        if not model or not system.try_add_object_to_edit(model):
            raise RuntimeError("Could not edit " + path)
        try:
            fit_body(system, model, spec)
            fit_face(system, model, spec)
            # Face edits can also change the neck. Verify the full set before saving.
            sizes = body_targets(system.get_body_constraints(model), spec)
            ue.log("PINEVEIL active body targets " + str(sizes))
            catalog.set_metadata_tag(model, "PineveilStory", story)
        finally:
            system.remove_object_to_edit(model)
        if not catalog.save_loaded_asset(model, only_if_is_dirty=False):
            raise RuntimeError("Could not save " + path)
        ue.log("PINEVEIL saved " + path)


if __name__ == "__main__":
    main()
