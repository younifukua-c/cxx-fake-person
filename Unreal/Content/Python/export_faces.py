"""Export only the current edited subject in an unattended UE 5.9 commandlet.
Intermediate mesh data stays under Saved. No cloud services or autorigging.
"""
import json
from pathlib import Path
import sys
import unreal as ue

sys.path.insert(0, str(Path(__file__).resolve().parent))
from subject_catalog import selected, source

folder = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))
system = ue.get_editor_subsystem(ue.MetaHumanCharacterEditorSubsystem)
cast = selected(ue.SystemLibrary.get_command_line(), ue.EditorAssetLibrary.does_asset_exist)


def preview_meshes():
    return {m.get_path_name(): m for m in ue.ObjectIterator(ue.SkeletalMesh)
            if m.get_path_name().startswith(system.get_path_name() + ".FaceMesh_")}


for role, spec in cast.items():
    name = spec["asset"]
    asset = ue.EditorAssetLibrary.load_asset(source(role))
    if not isinstance(asset, ue.MetaHumanCharacter) or ue.EditorAssetLibrary.get_metadata_tag(asset, "PineveilStory") != role:
        raise RuntimeError("Invalid or unverified character " + name)
    before = set(preview_meshes())
    if not system.try_add_object_to_edit(asset):
        raise RuntimeError("Not editable " + name)
    try:
        meshes = preview_meshes()
        created = set(meshes) - before
        if len(created) != 1:
            raise RuntimeError("Ambiguous preview for " + name)
        mesh = meshes[created.pop()]
        vertices, triangles = system.get_mesh_data_for_conforming(mesh)
        if not vertices or not triangles:
            raise RuntimeError("No editable head mesh " + name)
        data = dict(points=[[v.x, v.y, v.z] for v in vertices], faces=list(triangles))
        (folder / (name + "-preview.json")).write_text(json.dumps(data), encoding="utf8")
        ue.log(f"PINEVEIL {role} {name} {len(vertices)} vertices, {len(triangles)//3} triangles")
    finally:
        system.remove_object_to_edit(asset)
