"""Read the Dusk level transforms and the real source triangles. Never save the map."""
import hashlib
import json
from pathlib import Path
import unreal as ue
from furniture_parts import Q, ASSET, OUTPUT, FOLDER


def read(actor, target=None):
    component = actor.get_component_by_class(ue.StaticMeshComponent)
    source = ue.load_asset(FOLDER+"/"+target) if target else component.static_mesh
    mesh = ue.DynamicMesh()
    _, outcome = ASSET.copy_mesh_from_static_mesh_v2(source, mesh, ue.GeometryScriptCopyMeshFromAssetOptions(),
                                                     ue.GeometryScriptMeshReadLOD())
    if outcome != ue.GeometryScriptOutcomePins.SUCCESS:
        raise ValueError(source.get_path_name())
    transform = actor.get_actor_transform()
    basis = [ue.MathLibrary.transform_location(transform, ue.Vector(*p))
             for p in ((0,0,0),(1,0,0),(0,1,0),(0,0,1))]
    points = []
    for i in range(Q.get_vertex_count(mesh)):
        p, valid = Q.get_vertex_position(mesh, i)
        if not valid:
            raise ValueError("Vertex gap")
        points.append([round(c, 4) for c in (p.x,p.y,p.z)])
    indices = []
    for t in range(mesh.get_triangle_count()):
        tri, valid = Q.get_triangle_indices(mesh, t)
        if not valid:
            raise ValueError("Triangle gap")
        indices.append([tri.x, tri.y, tri.z])
    asset = source.get_path_name().split(".")[0]
    file = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_content_dir()))/(asset[6:]+".uasset")
    return dict(asset=asset, sha256=hashlib.sha256(file.read_bytes()).hexdigest(),
                basis=[[v.x,v.y,v.z] for v in basis], points=points, faces=indices)


def survey():
    if not ue.EditorLoadingAndSavingUtils.load_map("/Game/Pineveil/Daily/Dusk"):
        raise ValueError("Dusk")
    actors = ue.get_editor_subsystem(ue.EditorActorSubsystem).get_all_level_actors()
    tagged = {str(t): a for a in actors for t in a.tags if str(t) != "Pineveil"}
    selected = """Oak_floor Tiled_floor Lodge Bedroom_side Pantry_wall Scullery East_wall
        North_kitchen Farmhouse_kitchen Store_partition Store_shelves Washroom Office
        Water_closet Washstand Entry_porch FarmhouseFront Cutaway_sill Wall_by_the_stairs
        Main_bedroom Second_bedroom dining dining_near dining_west dining_east dining_far
        Hearth_room sofa tea desk fireside Butcher_block Architecture crate""".split()
    bounds={}
    for key,actor in tagged.items():
        center,extent=actor.get_actor_bounds(False)
        if center.x-extent.x < 560 and center.y+extent.y > 1220 and center.y-extent.y<1560:
            bounds[key]=[[p.x, p.y, p.z] for p in (center,extent)]
    (OUTPUT/"storage.json").write_text(json.dumps(bounds),encoding="utf-8")
    assets = {}
    for key in selected:
        fitted = {"Store_partition":"Fitted_Store_partition", "Store_shelves":"Crockery_Utility", "Main_bedroom":"Fitted_Main_bedroom",
                  "Second_bedroom":"Fitted_Second_bedroom"}.get(key)
        assets[key] = read(tagged[key], fitted)
    (OUTPUT/"survey.json").write_text(json.dumps(assets, separators=(",", ":")),encoding="utf-8")


survey()
