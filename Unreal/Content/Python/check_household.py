"""Reopen the cast in a separate editor process and verify the saved sculpts."""
import json
from pathlib import Path
import unreal as ue

content = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_content_dir()))
cast = json.loads((content / "Python" / "household.json").read_text(encoding="utf8"))
system = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
report = {}
for role, spec in cast.items():
    path = "/Game/Pineveil/People/" + spec["asset"]
    asset = ue.EditorAssetLibrary.load_asset(path)
    if not isinstance(asset, ue.MetaHumanCharacter):
        raise RuntimeError("Missing MetaHuman: " + path)
    if ue.EditorAssetLibrary.get_metadata_tag(asset, "PineveilStory") != role:
        raise RuntimeError("Unexpected story ID: " + path)
    if not system.try_add_object_to_edit(asset):
        raise RuntimeError("Not editable: " + path)
    try:
        points = [[p.x, p.y, p.z] for p in system.get_face_landmarks(asset)]
        if len(points) != 79:
            raise RuntimeError("Unexpected face landmark count")
        sizes = {str(d.name):d.target_measurement for d in system.get_body_constraints(asset) if d.is_active}
        for k,v in spec["body"].items():
            if k not in sizes or abs(sizes[k]-v) > .1:
                raise RuntimeError(f"{role} measurement mismatch: {k} {sizes.get(k)} vs {v}")
        # Local distances are invariant to the height of the adult figure.
        shape = [points[28][0]-points[1][0], points[64][1]-points[6][1],
                 points[6][2]-points[62][2], points[23][0]-points[66][0],
                 points[64][2]-points[6][2], points[10][2]-points[6][2],
                 points[32][0]-points[48][0], points[38][0]-points[54][0]]
        if any(max(abs(a-b) for a,b in zip(shape,row["shape"])) < .08 for row in report.values()):
            raise RuntimeError("Indistinguishable head proportions")
        report[role] = dict(asset=path, body=sizes, shape=shape, landmarks=points)
        ue.log(f"PINEVEIL verified {role} {len(points)} {shape}")
    finally:
        system.remove_object_to_edit(asset)
saved = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
(saved / "HouseholdReport.json").write_text(json.dumps(report,indent=2),encoding="utf8")
ue.log("PINEVEIL verified household")
