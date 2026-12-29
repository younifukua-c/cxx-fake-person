"""Build local centimetre meshes from authored triangles. Keep existing PineFinish UVs and slots."""
import json
import unreal as ue
from furniture_parts import FOLDER, OUTPUT, SOURCE, publish_mesh, publish


def build(name, parts, output, size):
    mesh = ue.DynamicMesh()
    slots = []
    triangles = 0
    for key, data in parts.items():
        finish = 'PineFinish'+key
        mat = ue.load_asset(SOURCE.replace("StaticMeshes/", "Materials/")+finish)
        if not mat:
            raise ValueError(finish)
        slots.append(ue.StaticMaterial(material_interface=mat, material_slot_name=finish))
        buf = ue.GeometryScriptSimpleMeshBuffers()
        buf.vertices = [ue.Vector(*p) for p in data["vertices"]]
        buf.normals = [ue.Vector(*p) for p in data["normals"]]
        buf.uv0 = [ue.Vector2D(*p) for p in data["uv0"]]
        buf.triangles = [ue.IntVector(*p) for p in data["triangles"]]
        ue.GeometryScript_MeshEdits.append_buffers_to_mesh(mesh, buf, len(slots)-1, True)
        triangles += len(data["triangles"])
        if triangles != mesh.get_triangle_count():
            raise ValueError(f"Triangle loss in {name} slot {key}: {triangles} vs {mesh.get_triangle_count()}")
    # Share the native cooking and collision setup, never edit the template asset.
    source = ue.load_asset(SOURCE+"Farmhouse_kitchen")
    info = dict(sizeCm=size, triangles=triangles, finishes=list(parts))
    target, info = publish_mesh(source, output, mesh, info, slots)
    bounds = target.get_bounding_box()
    extent = bounds.max-bounds.min
    if max(abs(a-b) for a,b in zip((extent.x,extent.y,extent.z),size))>.015 or abs(bounds.min.z)>.01:
        raise ValueError(f"Support or footprint changed {name}: {extent}")
    return target, info


stock = json.loads((OUTPUT/"stock.json").read_text())
publish([(key,d["parts"],"N01_"+key,d["size"]) for key,d in stock.items()
         if not ue.EditorAssetLibrary.does_asset_exist(FOLDER+"/N01_"+key)], build)
