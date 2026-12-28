"""Author two new Dusk room derivatives from original Static Mesh assets, offline only."""
import hashlib
import json
import math
import os
from pathlib import Path
import traceback
import unreal as ue

OUTPUT = Path(os.environ["PINEVEIL_CHECK_DIR"])
FOLDER = "/Game/Pineveil/Daily/Furniture"
SOURCE = "/Game/Pineveil/Manor/Geometry/Estate/StaticMeshes/"
SPECS = {
    "Main_bedroom": ("1e0278ffbb60131e23765b79eda64ebad6b633e85a870da82fa678c1aaf9df25",
                     (139.353228, 477.646065), (.957561868, -.288227806), 122.4, 140.0),
    "Second_bedroom": ("999756afe85e1e85a0fc0d27b1046389783de61272621ec8bf6cb386b891a3f0",
                       (865.345573, 356.831717), (.958597995, -.284762854), 74.4, 80.0)
}
Q = ue.GeometryScript_MeshQueries
ASSET = ue.GeometryScript_AssetUtils


def groups(mesh, points):
    # Work by connected part, never by a box cutting through window trim.
    links = list(range(len(points)))
    def root(i):
        while links[i] != i:
            links[i] = links[links[i]]
            i = links[i]
        return i
    for t in range(mesh.get_triangle_count()):
        ids, valid = Q.get_triangle_indices(mesh, t)
        if not valid:
            raise ValueError("Non-compact source")
        a = root(ids.x)
        links[root(ids.y)] = a
        links[root(ids.z)] = a
    parts = {}
    for i in range(len(points)):
        parts.setdefault(root(i), []).append(i)
    return parts.values()


def fit(name, mesh):
    _, (x, y), (c, s), width, desired = SPECS[name]
    # Keep the double against its original wall. Lay the single along
    # East_wall rather than extending its foot across the sliding doorway.
    double = name == "Main_bedroom"
    hx, hy = (x, y) if double else (882, 387)
    yaw = math.atan2(s, c) if double else math.atan2(-304.49, 368.97)
    u, v = math.cos(yaw), math.sin(yaw)
    local = []
    for i in range(Q.get_vertex_count(mesh)):
        p, valid = Q.get_vertex_position(mesh, i)
        if not valid:
            raise ValueError("Vertex ID gap")
        local.append(((p.x-x)*c+(p.y-y)*s, (p.y-y)*c-(p.x-x)*s, p.z))
    changed = {}
    corners = set()
    for part in groups(mesh, local):
        coords = [local[i] for i in part]
        a, b, h = map(min, zip(*coords))
        r, f, z = map(max, zip(*coords))
        frame = a >= -5.7 and r <= width+5.7 and b >= -5.7 and f <= 162.5 and z <= 88.1
        quilt = a >= -13 and r <= width+14 and b > 31 and f <= 161 and r-a > width
        table = b >= 0 and f <= 42 and (width+10 <= a and r <= width+53 if double else -53 <= a and r <= -10)
        if not (frame or quilt or table):
            continue
        for i in part:
            side, length, height = local[i]
            if table:
                if double:
                    side += desired-width
            else:
                # Preserve the foot posts, pillows and headboard thickness.
                if abs(height-41.2) < .01 and min(abs(side),abs(side-width)) < .01 and min(abs(length),abs(length-156.8)) < .01:
                    corners.add((round(side, 1), round(length, 1)))
                side += (desired-width)*max(0, min(1, (side-6)/(width-12)))
                length += 43.2*max(0, min(1, (length-38)/110))
                height += 7.8*max(0, min(1, height/13.2))
            changed[i] = ue.Vector(hx+u*side-v*length, hy+v*side+u*length, height)
    if len(corners) != 4 or len(changed) < 4000 or len(changed) >= len(local):
        raise ValueError(f"Part selection {name}: {corners} {len(changed)} of {len(local)} at {local[0]}")
    for i, position in changed.items():
        _, ok = ue.GeometryScript_MeshEdits.set_vertex_position(mesh, i, position, True)
        if not ok:
            raise ValueError(f"Vertex write rejected {i}")
    return dict(vertices=len(local), changed=len(changed), head=[hx, hy], across=[u, v], width=desired,
                length=200, height=49, triangles=mesh.get_triangle_count())


def prepare(name):
    path = SOURCE+name
    file = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_content_dir()))/(path[6:]+".uasset")
    if hashlib.sha256(file.read_bytes()).hexdigest() != SPECS[name][0]:
        raise ValueError("Re-measure changed source "+name)
    source = ue.load_asset(path)
    mesh = ue.DynamicMesh()
    _, outcome = ASSET.copy_mesh_from_static_mesh_v2(source, mesh, ue.GeometryScriptCopyMeshFromAssetOptions(),
                                                     ue.GeometryScriptMeshReadLOD())
    if outcome != ue.GeometryScriptOutcomePins.SUCCESS:
        raise ValueError("Cannot read "+path)
    info = fit(name, mesh)
    asset_name = "Fitted_"+name
    if ue.EditorAssetLibrary.does_asset_exist(FOLDER+"/"+asset_name):
        raise ValueError("Preserving existing derivative "+asset_name)
    target = ue.AssetToolsHelpers.get_asset_tools().duplicate_asset(asset_name, FOLDER, source)
    # The original automatic Nanite proxy discards most bedding triangles.
    # Keep the full source for non-Nanite rendering and complex collision.
    nanite = target.get_editor_property("nanite_settings")
    nanite.set_editor_property("fallback_target", ue.NaniteFallbackTarget.PERCENT_TRIANGLES)
    nanite.set_editor_property("fallback_percent_triangles", 1.0)
    nanite.set_editor_property("fallback_relative_error", 0.0)
    target.set_editor_property("nanite_settings", nanite)
    options = ue.GeometryScriptCopyMeshToAssetOptions()
    options.enable_remove_degenerates = True
    options.enable_recompute_normals = True
    options.enable_recompute_tangents = True
    _, outcome = ASSET.copy_mesh_to_static_mesh(mesh, target, options, ue.GeometryScriptMeshWriteLOD())
    info["originalFallback"] = source.get_num_triangles(0)
    info["fittedFallback"] = target.get_num_triangles(0)
    check = ue.DynamicMesh()
    _, read = ASSET.copy_mesh_from_static_mesh_v2(target, check, ue.GeometryScriptCopyMeshFromAssetOptions(),
                                                  ue.GeometryScriptMeshReadLOD())
    if (outcome != ue.GeometryScriptOutcomePins.SUCCESS or read != ue.GeometryScriptOutcomePins.SUCCESS
            or check.get_triangle_count() != mesh.get_triangle_count() or target.get_num_triangles(0) < mesh.get_triangle_count()):
        raise ValueError(f"Mesh topology changed {name} {outcome}: {source.get_num_triangles(0)} to {target.get_num_triangles(0)}, input={info}")
    def finishes(asset):
        return [(m.material_slot_name, m.material_interface) for m in asset.get_editor_property("static_materials")]
    if finishes(source) != finishes(target):
        raise ValueError("Finish slots changed "+name)
    return target, info


def main():
    report = {}
    try:
        targets = []
        for name in SPECS:
            asset, report[name] = prepare(name)
            targets.append(asset)
        for asset in targets:
            if not ue.EditorAssetLibrary.save_loaded_asset(asset, False):
                raise ValueError("Could not save "+asset.get_path_name())
        report["ok"] = True
    except Exception:
        report["error"] = traceback.format_exc()
        raise
    finally:
        (OUTPUT/"furniture.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


main()
