"""Reopen the cast in a separate editor process and verify the saved sculpts."""
from contextlib import contextmanager
import json
import math
from pathlib import Path
import sys
import unreal as ue

sys.path.insert(0, str(Path(__file__).resolve().parent))
from subject_catalog import CAST as cast, body_targets, preset, role_arg, selected, source

system = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)


@contextmanager
def verified_subject(role):
    """Recheck the actual asset in memory, including on a clean machine without Saved."""
    if role not in cast:
        raise ValueError("Unknown household role: " + role)
    spec = cast[role]
    path = source(role)
    asset = ue.EditorAssetLibrary.load_asset(path)
    if not isinstance(asset, ue.MetaHumanCharacter):
        raise RuntimeError("Missing MetaHuman: " + path)
    if ue.EditorAssetLibrary.get_metadata_tag(asset, "PineveilStory") != role:
        raise RuntimeError("Unexpected story ID: " + path)
    if spec.get("sculpt_from_preset") and (
            asset.get_path_name().split(".")[0] != path
            or ue.EditorAssetLibrary.get_metadata_tag(asset, "PineveilSculptBase") != preset(role, sculpt=True)):
        raise RuntimeError("Unverified sculpt source: " + path)
    if not system.try_add_object_to_edit(asset):
        raise RuntimeError("Not editable: " + path)
    try:
        points = [[p.x, p.y, p.z] for p in system.get_face_landmarks(asset)]
        if len(points) != 79 or not all(math.isfinite(v) for point in points for v in point):
            raise RuntimeError("Invalid face landmarks: " + role)
        sizes = body_targets(system.get_body_constraints(asset), spec)
        # Local distances are invariant to the height of the adult figure.
        shape = [points[28][0]-points[1][0], points[64][1]-points[6][1],
                 points[6][2]-points[62][2], points[23][0]-points[66][0],
                 points[64][2]-points[6][2], points[10][2]-points[6][2],
                 points[32][0]-points[48][0], points[38][0]-points[54][0]]
        yield asset, dict(asset=path, body=sizes, shape=shape, landmarks=points)
    finally:
        system.remove_object_to_edit(asset)


def check_household(command=""):
    report = {}
    # A single role request must not truncate the shared household report.
    required = role_arg(command)
    roles = selected(command, ue.EditorAssetLibrary.does_asset_exist)
    if required and not ue.EditorAssetLibrary.does_asset_exist(source(required)):
        raise RuntimeError("Missing requested source: " + source(required))
    for role in roles:
        with verified_subject(role) as (_, row):
            for other in report.values():
                if max(abs(a-b) for a, b in zip(row["shape"], other["shape"])) < .08:
                    raise RuntimeError("Indistinguishable head proportions")
            report[role] = row
            ue.log(f"PINEVEIL verified {role} {len(row['landmarks'])} {row['shape']}")
    saved = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
    name = f"HouseholdReport-{required}.json" if required else "HouseholdReport.json"
    (saved / name).write_text(json.dumps(report, indent=2), encoding="utf8")
    ue.log("PINEVEIL verified " + (required or "household") + " -> " + name)


if __name__ == "__main__":
    check_household(ue.SystemLibrary.get_command_line())
