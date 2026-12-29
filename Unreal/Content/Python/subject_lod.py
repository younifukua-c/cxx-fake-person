"""Measure one garment in an isolated editor import. No save, cook or live LOD changes."""
import json
from pathlib import Path
import re
import shlex
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from daily_motion import option
from subject_catalog import CAST, garment_source, role_arg

# Trial ratios relative to this import's LOD0, never a distance switch or shipping setting.
RETAIN = {"outerwear": (.65, .35), "trousers": (.60, .30), "footwear": (.40, .16)}
TRIAL_ROOT = "/Game/Developers/Pineveil/LODTrial"


def sync_record(name, sync):
    """Keep drive order and per-part remaps. An empty template is not a runtime observation."""
    prop = sync.get_editor_property
    return dict(name=name, forced=prop("forced_lod"), minimum=prop("min_lod"),
                order=[dict(name=str(part.name), mode=str(part.sync_option.name))
                       for part in prop("components_to_sync")],
                mapping={str(key): list(data.mapping) for key,data in prop("custom_lod_mapping").items()})


def component_lods(ue, parts, rows, sync):
    """Inspect each bound mesh once, even when more than one template references it."""
    reader = ue.get_editor_subsystem(ue.SkeletalMeshEditorSubsystem)
    users, meshes, templates = {}, {}, {}
    for name,part in parts.items():
        path = rows[name]["mesh"]
        users.setdefault(path,[]).append(name)
        if path not in meshes:
            meshes[path] = levels(reader, part.get_skeletal_mesh_asset())
        template = {}
        for key in ("leader_pose_component", "anim_class"):
            try:
                ref = part.get_editor_property(key)
                template[key] = ref.get_path_name() if ref else None
            except Exception as error:
                # Some post-construction bindings cannot be read on a template.
                template[key] = {"unavailable": str(error)}
        templates[name] = template
    duplicates = {path:names for path,names in users.items() if len(names)>1}
    return dict(sync=sync, components=templates, levels=meshes, repeated_meshes=duplicates)


def targets(part, triangles):
    if type(triangles) is not int or triangles <= 0:
        raise ValueError("Missing base triangles")
    return [triangles, *(round(triangles * fraction) for fraction in RETAIN[part])]


def source_id(role, part):
    spec = CAST.get(role, {})
    digest = spec.get("body_dna_sha256")
    if not digest or any(k != role and v.get("body_dna_sha256") == digest for k, v in CAST.items()):
        raise ValueError("Need an independent, registered body")
    item = spec.get(part + "_source")
    if part not in RETAIN or not item or not item["file"].startswith("SK_" + spec["asset"] + "_"):
        raise ValueError("Need a fitted source for this body")
    stem = Path(item["file"]).stem
    return dict(body=digest, source=item["sha256"], package=f"{TRIAL_ROOT}/{spec['asset']}/{stem}")


def levels(reader, mesh):
    """Read the editor's actual model counts, including imported LODs."""
    # UE's Python name break iterator can split the final acronym in ListLODs.
    read = getattr(reader, "list_lods", None) or getattr(reader, "list_lo_ds", None)
    if not read:
        raise RuntimeError("SkeletalMeshEditorSubsystem.ListLODs unavailable")
    rows = [dict(index=row.index, generated=row.is_generated, triangles=row.num_triangles,
                 vertices=row.num_vertices, sections=row.num_sections, screen=row.screen_size)
            for row in read(mesh)]
    if not rows or any(row["index"] != i or min(row["vertices"], row["triangles"], row["sections"]) < 1
                       for i, row in enumerate(rows)):
        raise RuntimeError("No usable skeletal LOD readback")
    return rows


def inspect_levels(reader, mesh, part, trial=False):
    before = levels(reader, mesh)
    report = dict(existing=before, target_triangles=targets(part, before[0]["triangles"]))
    if not trial:
        return report
    if len(before) != 1 or before[0]["generated"] or mesh.get_editor_property("lod_settings"):
        raise ValueError("Preserve existing or shared LODs")
    if len(mesh.get_editor_property("mesh_clothing_assets")):
        raise ValueError("Preserve cloth assets and section bindings")
    count = len(report["target_triangles"])

    def generate():
        if not reader.regenerate_lod(mesh, count, False, False):
            raise RuntimeError("Skeletal mesh reduction unavailable")
        after = levels(reader, mesh)
        if len(after) != count or after[0] != before[0] or not all(row["generated"] for row in after[1:]):
            raise RuntimeError("Unexpected base or generated LODs")
        return after

    generate()
    # Only the two new trial levels receive settings. Check the actual editor
    # values as well as counts, since default reductions also decrease counts.
    for index, fraction in enumerate(RETAIN[part], 1):
        settings = reader.get_lod_properties(mesh, index)
        if "ReductionSettings" not in settings:
            raise RuntimeError("Reduction properties unavailable")
        value = ("(BaseLOD=0,TerminationCriterion=SMTC_NumOfTriangles,"
                 f"NumOfTrianglesPercentage={fraction},bLockEdges=True,bRemapMorphTargets=True)")
        reader.set_lod_properties(mesh, index, {"ReductionSettings": value})
        stored = reader.get_lod_properties(mesh, index)["ReductionSettings"]
        ratio = re.search(r"\bNumOfTrianglesPercentage\s*=\s*([\d.eE+-]+)", stored)
        if not ratio or abs(float(ratio[1]) - fraction) > 1e-5:
            raise RuntimeError("Trial reduction ratio was not applied")
    result = generate()
    if any(b["triangles"] >= a["triangles"] for a, b in zip(result, result[1:])):
        raise RuntimeError("No descending reduction, keep source")
    report.update(unsaved_trial=result, delta_triangles=[
        row["triangles"] - target for row, target in zip(result, report["target_triangles"])])
    return report


def run(ue, bindings, skin_stats):
    from subject_fit import joint_fit

    command = ue.SystemLibrary.get_command_line()
    args = shlex.split(command, posix=False)
    role, part = role_arg(command), option(args, "-PineveilGarment=")
    flags = {arg.strip('"').lower() for arg in args}
    trial = "-pineveillodtrial" in flags
    if trial and ("-run=pythonscript" not in flags or any(f.startswith("-pineveilcheck") for f in flags)):
        raise ValueError("Trial requires a separate editor commandlet")
    report = source_id(role, part)
    original = garment_source(role, part)
    mesh = ue.EditorAssetLibrary.load_asset(report["package"])
    if not isinstance(mesh, ue.SkeletalMesh) or mesh.get_path_name().split(".")[0] != report["package"]:
        raise RuntimeError("Missing dedicated study mesh or redirected import")
    imported = Path(mesh.get_editor_property("asset_import_data").get_first_filename()).resolve()
    expected = Path(__file__).resolve().parents[2] / "WardrobeSources" / original["file"]
    if imported != expected.resolve():
        raise RuntimeError("Wrong import source")
    actor = bindings((role,))["subjects"][role]
    if mesh.get_editor_property("skeleton").get_path_name() != actor["body_skeleton"]:
        raise RuntimeError("Wrong skeleton")
    if any(row["mesh"] == mesh.get_path_name() for row in actor["parts"].values()):
        raise RuntimeError("Never edit a bound component")
    reference = next(row["reference_cm"] for row in actor["parts"].values() if row["mesh"] == actor["body_mesh"])
    skin = skin_stats(mesh, part)
    if not skin.get("regions") or not all(skin["regions"].values()):
        raise RuntimeError("Incomplete bilateral skin weights")
    fit = joint_fit(ue, mesh, part, skin, reference["joints"], reference["rotations_xyzw"])
    if fit["status"] != "aligned":
        raise RuntimeError("Recheck garment bind")
    reader = ue.get_editor_subsystem(ue.SkeletalMeshEditorSubsystem)
    report.update(inspect_levels(reader, mesh, part, trial))
    ue.log("PINEVEIL garment LOD " + json.dumps(report))


if __name__ == "__main__":
    import unreal
    from subject_binding import bindings, skin_stats
    run(unreal, bindings, skin_stats)
