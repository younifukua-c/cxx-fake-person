"""Read-only Dusk contract probe in an uncooked UE game world. No editor asset edits."""
import json
import os
from pathlib import Path
import traceback
import unreal as ue

output = Path(os.environ["PINEVEIL_CHECK_DIR"])
result = {"ok": False, "render": False}
try:
    world = ue.find_object(None, "/Game/Pineveil/Daily/Dusk.Dusk")
    pc = ue.GameplayStatics.get_player_controller(world, 0)
    actors = ue.GameplayStatics.get_all_actors_of_class(world, ue.Actor)
    tagged = {str(t): a for a in actors for t in a.tags if str(t) != "Pineveil"}
    result.update(actors=len(actors), controller=pc.get_class().get_name(), tags=sorted(tagged))
    result["navigation"] = [a.get_class().get_name() for a in actors
                            if "NavMesh" in a.get_class().get_name() or "Navigation" in a.get_class().get_name()]
    from native_telemetry import capture, verify_mount
    result["authoring"] = capture(actors,tagged)
    result["fixtures"] = verify_mount(actors, tagged, result["authoring"])
    result["collision"] = {}
    for tag in ("Oak_floor", "FarmhouseFront", "Entry_porch", "dining", "sofa"):
        component = tagged[tag].get_component_by_class(ue.StaticMeshComponent)
        if component is not None:
            result["collision"][tag] = str(component.get_collision_enabled())
    for name in ("Manor", "dining_near", "Father_Table", "Table_Cup", "FarmhouseFront",
                 "Cutaway_sill", "Entry_porch", "dining", "desk", "Cloudbreak", "AutumnSky"):
        if name not in tagged:
            raise RuntimeError("missing " + name)
    mesh = tagged["Father_Table"].skeletal_mesh_component
    result["mesh"] = mesh.get_skeletal_mesh_asset().get_path_name()
    result["slots"] = [mesh.get_material(i).get_name() for i in range(mesh.get_num_materials())]
    result["bones"] = [str(mesh.get_bone_name(i)) for i in range(mesh.get_num_bones())]
    if result["slots"][8:12] != ["DadSurface" + str(i) for i in range(8, 12)]:
        raise RuntimeError("Cup sections changed")
    for bone in ("Motion", "Hand_R", "EnamelCup"):
        if not mesh.does_socket_exist(bone):
            raise RuntimeError("Missing socket " + bone)
    result["bounds"] = {}
    for tag in ("dining", "dining_near", "desk", "sofa", "FarmhouseFront", "Entry_porch",
                "Cutaway_sill", "Well", "tea", "fireside", "Iron_gate", "Lodge", "Oak_floor"):
        center, extent = tagged[tag].get_actor_bounds(False)
        result["bounds"][tag] = [[p.x, p.y, p.z] for p in (center, extent)]
    for tag in ("Bedroom_side", "Pantry_wall", "Scullery", "Second_bedroom", "North_kitchen",
                "Farmhouse_kitchen", "Store_partition", "Store_shelves", "Landing", "Butcher_block",
                "dining_east", "dining_west", "dining_far", "Washroom", "Main_bedroom", "Wall_by_the_stairs"):
        if tag not in tagged:
            continue
        result["bounds"][tag] = [[p.x, p.y, p.z] for p in tagged[tag].get_actor_bounds(False)]
    if (output / "Contract.dll").is_file():
        from native_scene_contract import check
        result["contract"] = check(output, tagged, world, actors)
    registry = ue.AssetRegistryHelpers.get_asset_registry()
    deps = ue.AssetRegistryDependencyOptions()
    deps.set_editor_property("include_hard_package_references", True)
    deps.set_editor_property("include_soft_package_references", False)
    roots = registry.get_dependencies("/Game/Pineveil/Daily/Dusk", deps) or []
    result["directPackages"] = sorted(str(p) for p in roots)
    # Query real component shapes in the transient world. A collision flag
    # alone does not prove that the imported floor can support a character.
    result["placedBounds"] = {name: [[p.x, p.y, p.z] for p in tagged[name].get_actor_bounds(False)]
                              for name in ("dining_near", "dining_east")}
    result["floorHits"] = {}
    for tag in ("Oak_floor", "dining", "Entry_porch", "Well", "sofa", "Washroom", "Main_bedroom",
                "Water_closet", "Washstand", "Tiled_floor", "dining_east"):
        actor = tagged[tag]
        center, extent = actor.get_actor_bounds(False)
        result["bounds"].setdefault(tag, [[p.x, p.y, p.z] for p in (center, extent)])
        ignore = [a for a in actors if a != actor]
        ray = ue.Vector(0, 0, extent.z + 50)
        hit = ue.SystemLibrary.line_trace_single(world, center + ray, center - ray,
            ue.TraceTypeQuery.TRACE_TYPE_QUERY1, True, ignore, ue.DrawDebugTrace.NONE, False)
        result["floorHits"][tag] = bool(hit)
    path = os.environ["PINEVEIL_CHECK_RIG"]
    result["lateRig"] = dict(direct=path.split(".")[0] in result["directPackages"],
                             resident=bool(ue.find_object(None, path)))
    alternate = ue.load_object(None, path)
    if not isinstance(alternate, ue.SkeletalMesh) or alternate.get_path_name() != path:
        raise RuntimeError("Missing alternate mesh " + path)
    slots = [s.get_editor_property("material_interface") for s in alternate.get_editor_property("materials")]
    if not slots or any(not s or s.get_path_name().startswith("/Engine/EngineMaterials/Default") for s in slots):
        raise RuntimeError("Missing or fallback material " + path)
    result["lateRig"].update(path=path, materials=[s.get_name() for s in slots])
    result["ok"] = True
except Exception:
    result["error"] = traceback.format_exc()
    ue.log_error(result["error"])
finally:
    (output / "scene.json").write_text(json.dumps(result, indent=2), encoding="utf8")
