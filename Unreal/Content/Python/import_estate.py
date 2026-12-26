"""Import named, pivoted estate meshes once. Never replace an artist's changes."""
import json
import os
from pathlib import Path
import unreal as ue

root = Path(os.environ["UE_PINEVEIL_OUTPUT"])
dest = "/Game/Pineveil/Manor/Geometry"
lib = ue.EditorAssetLibrary
manifest = json.loads((root / "Estate.json").read_text())
if not lib.does_directory_exist(dest) or not lib.list_assets(dest, recursive=True, include_folder=False):
    job = ue.AssetImportTask()
    job.set_editor_property("filename", str(root / "Estate.glb"))
    job.set_editor_property("destination_path", dest)
    job.set_editor_property("save", True)
    job.set_editor_property("replace_existing", False)
    job.set_editor_property("automated", True)
    ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([job])
    print("PINEVEIL imported", len(job.get_objects()))

mesh_assets = {}
for path in lib.list_assets(dest, recursive=True, include_folder=False):
    obj = ue.load_asset(path)
    if not isinstance(obj, ue.StaticMesh):
        continue
    name = obj.get_name()
    box = obj.get_bounding_box()
    print("PINEVEIL asset", name, box.min, box.max)
    mesh_assets[name] = path
(root / "meshes.json").write_text(json.dumps(mesh_assets, indent=2))
if len(mesh_assets) != len(manifest["pivots"]):
    raise RuntimeError("Check mesh import before assembling the level")
print("PINEVEIL geometry verified", len(mesh_assets))
