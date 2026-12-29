"""Reuse authored mesh parts, material slots and UVs in UE furniture derivatives."""
import hashlib
import json
import os
from pathlib import Path
import traceback
import unreal as ue

OUTPUT = Path(os.environ["PINEVEIL_CHECK_DIR"])
FOLDER = "/Game/Pineveil/Daily/Furniture"
SOURCE = "/Game/Pineveil/Manor/Geometry/Estate/StaticMeshes/"
Q = ue.GeometryScript_MeshQueries
ASSET = ue.GeometryScript_AssetUtils


def groups(mesh, points, weld=False):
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
    if weld:
        # Join the coincident UV seams in the selection only. The mesh
        # keeps every original wedge and all its normals and UVs.
        positions = {}
        for i, p in enumerate(points):
            key = tuple(round(q, 3) for q in p)
            links[root(i)] = root(positions.setdefault(key, i))
    parts = {}
    for i in range(len(points)):
        parts.setdefault(root(i), []).append(i)
    return parts.values()


def prepare(name, fingerprint, asset_name, fit):
    path = SOURCE+name
    file = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_content_dir()))/(path[6:]+".uasset")
    if hashlib.sha256(file.read_bytes()).hexdigest() != fingerprint:
        raise ValueError("Re-measure changed source "+name)
    source = ue.load_asset(path)
    mesh = ue.DynamicMesh()
    _, outcome = ASSET.copy_mesh_from_static_mesh_v2(source, mesh, ue.GeometryScriptCopyMeshFromAssetOptions(),
                                                     ue.GeometryScriptMeshReadLOD())
    if outcome != ue.GeometryScriptOutcomePins.SUCCESS:
        raise ValueError("Cannot read "+path)
    info = fit(name, mesh)
    return publish_mesh(source, asset_name, mesh, info)


def publish_mesh(source, asset_name, mesh, info, materials=None):
    name = source.get_name()
    if ue.EditorAssetLibrary.does_asset_exist(FOLDER+"/"+asset_name):
        raise ValueError("Preserving existing derivative "+asset_name)
    target = ue.AssetToolsHelpers.get_asset_tools().duplicate_asset(asset_name, FOLDER, source)
    # The original automatic Nanite proxy can discard silhouette and contact details.
    # Keep the full source for non-Nanite rendering and complex collision.
    nanite = target.get_editor_property("nanite_settings")
    nanite.set_editor_property("fallback_target", ue.NaniteFallbackTarget.PERCENT_TRIANGLES)
    nanite.set_editor_property("fallback_percent_triangles", 1.0)
    nanite.set_editor_property("fallback_relative_error", 0.0)
    target.set_editor_property("nanite_settings", nanite)
    options = ue.GeometryScriptCopyMeshToAssetOptions()
    options.enable_remove_degenerates = True
    if materials:
        target.set_editor_property("static_materials", materials)
    options.enable_recompute_normals = not materials
    options.enable_recompute_tangents = True
    _, outcome = ASSET.copy_mesh_to_static_mesh(mesh, target, options, ue.GeometryScriptMeshWriteLOD())
    info["originalFallback"] = source.get_num_triangles(0)
    info["fittedFallback"] = target.get_num_triangles(0)
    check = ue.DynamicMesh()
    _, read = ASSET.copy_mesh_from_static_mesh_v2(target, check, ue.GeometryScriptCopyMeshFromAssetOptions(),
                                                  ue.GeometryScriptMeshReadLOD())
    if (outcome != ue.GeometryScriptOutcomePins.SUCCESS or read != ue.GeometryScriptOutcomePins.SUCCESS
            or check.get_triangle_count() != mesh.get_triangle_count() or target.get_num_triangles(0) < mesh.get_triangle_count()-info.get("coincident", 0)):
        raise ValueError(f"Mesh topology changed {name} {outcome}: {source.get_num_triangles(0)} to {target.get_num_triangles(0)}, input={info}")
    def finishes(asset):
        return [(m.material_slot_name, m.material_interface) for m in asset.get_editor_property("static_materials")]
    expected = finishes(source) if not materials else [(m.material_slot_name, m.material_interface) for m in materials]
    if expected != finishes(target):
        raise ValueError("Finish slots changed "+name)
    return target, info


def publish(jobs, build=prepare):
    report = {}
    try:
        targets = []
        for name, fingerprint, output, transform in jobs:
            asset, report[output] = build(name, fingerprint, output, transform)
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
