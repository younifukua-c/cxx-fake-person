"""Read assembled Actor templates without spawning into a level or saving content.

Use -PineveilRole=<story> for one study, no flags for all studies, or
-PineveilPair or -PineveilFamily for complete, independent actors.
Add -PineveilMeasureContacts to read LOD0 skin and soles plus template LOD mappings.
"""
import json
import math
from pathlib import Path
import re
import shlex
import sys

import unreal as ue

sys.path.insert(0, str(Path(__file__).resolve().parent))
from assemble_subject import assemble
from subject_catalog import CAST, FAMILY, PAIR, authoring_record, distinct_subjects, folder, require_family, role_arg
from subject_takes import LOCOMOTION, PHASES
from subject_fit import contact_surfaces, joint_fit, reference_rotation


CORE = ("pelvis", "spine_03", "neck_01", "head")
FINGERS = ("thumb", "index", "middle", "ring", "pinky")
LIMBS = ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball")
LIMBS += tuple(f"{digit}_0{segment}" for digit in FINGERS for segment in (1, 2, 3))
BODY = set(CORE) | {bone + "_" + side for bone in LIMBS for side in ("l", "r")}
FACE = {"facial_c_facialroot", "facial_c_jaw", "facial_l_eye", "facial_r_eye"}


def skin_stats(mesh, garment=None):
    """Read the original vertex influences, without committing any modifier changes."""
    if not hasattr(ue, "SkinWeightModifier"):
        return {"status": "modifier_unavailable"}
    modifier = ue.SkinWeightModifier()
    if not modifier.set_skeletal_mesh(mesh):
        return {"status": "source_unavailable"}
    count = modifier.get_num_vertices()
    mixed = 0
    regions = {"shoulder": ("clavicle_", "upperarm_"), "elbow": ("lowerarm_",),
               "hand": ("hand_", "index_", "thumb_"), "knee": ("calf_",)}
    if garment == "outerwear":
        regions = {joint+"_"+side: (joint+"_"+side,)
                   for joint in ("upperarm", "lowerarm") for side in ("l", "r")}
    if garment == "trousers":
        regions = {joint+"_"+side: (joint+"_"+side,)
                   for joint in ("thigh", "calf") for side in ("l", "r")}
    if garment == "footwear":
        regions = {side: ("foot_"+side, "ball_"+side) for side in ("l", "r")}
    blends = {name: 0 for name in regions}
    for index in range(count):
        weights = modifier.get_vertex_weights(index)
        if (any(not math.isfinite(w) or w < 0 for w in weights.values())
                or abs(sum(weights.values()) - 1) > .001):
            raise RuntimeError(f"Invalid skin weights at vertex {index}")
        active = [str(bone).lower() for bone, w in weights.items() if w > .001]
        if len(active) < 2 and garment != "footwear":
            continue
        mixed += int(len(active) > 1)
        for region, prefixes in regions.items():
            if any(name.startswith(prefixes) for name in active):
                blends[region] += 1
    if garment != "footwear" and (not mixed or not all(blends.values())):
        raise RuntimeError(f"Missing blended influences on {garment or 'body'} {blends}")
    return dict(status="read", vertices=count, blended=mixed, regions=blends)


def pigment_slots(component):
    """List template parameters. Layer and cooked availability require runtime checks."""
    editor = ue.MaterialEditingLibrary
    names = list(component.get_material_slot_names())
    slots = []
    for i in range(component.get_num_materials()):
        material = component.get_material(i)
        row = dict(index=i, slot=str(names[i]) if i < len(names) else None,
                   material=material.get_path_name() if material else None, scalars=[])
        slots.append(row)
        if not material:
            continue
        for raw in editor.get_scalar_parameter_names(material):
            key = str(raw)
            if not key.casefold().endswith("whiteamount") and key.casefold() not in (
                    "showbakedgroomtextures", "seed"):
                continue
            row["scalars"].append(key)
    return slots


def components(blueprint, sync=None, *, hair_name=None):
    system = ue.get_engine_subsystem(ue.SubobjectDataSubsystem)
    api = ue.SubobjectDataBlueprintFunctionLibrary
    parts, grooms = {}, {}
    for handle in system.k2_gather_subobject_data_for_blueprint(blueprint):
        data = api.get_data(handle)
        obj = api.get_object_for_blueprint(data, blueprint)
        name = str(api.get_variable_name(data))
        if sync is not None and isinstance(obj, getattr(ue, "LODSyncComponent", ())):
            from subject_lod import sync_record
            sync.append(sync_record(name, obj))
        if isinstance(obj, ue.GroomComponent):
            groom = obj.get_editor_property("groom_asset")
            anchor = obj.get_editor_property("binding_asset")
            if not groom:
                continue
            if name in grooms:
                raise RuntimeError("Ambiguous groom " + name)
            target = anchor.get_editor_property("target_skeletal_mesh") if anchor else None
            if anchor and anchor.get_editor_property("groom") != groom:
                raise RuntimeError("Mismatched groom binding " + name)
            grooms[name] = dict(asset=groom.get_path_name(),
                                binding=anchor.get_path_name() if anchor else None,
                                target=target.get_path_name() if target else None)
            if name == hair_name:
                grooms[name]["pigment_slots"] = pigment_slots(obj)
        if isinstance(obj, ue.SkeletalMeshComponent) and obj.get_skeletal_mesh_asset():
            if name in parts:
                raise RuntimeError("Ambiguous skeletal component " + name)
            parts[name] = obj
    return parts, grooms


def materials(role, component):
    """Suggest per-instance dyes only on the actual default clothing slots."""
    names = list(component.get_material_slot_names())
    rows = []
    for i in range(component.get_num_materials()):
        mat = component.get_material(i)
        if not mat or i >= len(names) or mat.get_name().startswith("DadSurface"):
            raise RuntimeError("Missing material or a preview material left on " + role)
        slot = str(names[i])
        row = dict(slot=slot, material=mat.get_path_name())
        match = re.fullmatch(r"M_DG_bodyShape[A-F]_(Shirt|Short)", slot)
        if match:
            params = {str(n) for n in ue.MaterialEditingLibrary.get_vector_parameter_names(mat)}
            if "diffuse_color" in params:
                row.update(vector="diffuse_color", srgb=CAST[role]["dyes_srgb"][match[1]])
        rows.append(row)
    return rows


def component_record(role, name, component):
    mesh = component.get_skeletal_mesh_asset()
    skeleton = mesh.get_editor_property("skeleton")
    if not skeleton:
        raise RuntimeError("Missing skeleton on " + name)
    tags = {str(k): str(v) for k, v in ue.EditorAssetLibrary.get_tag_values(mesh.get_path_name()).items()}
    record = dict(name=name, mesh=mesh.get_path_name(), skeleton=skeleton.get_path_name(),
                  materials=materials(role, component))
    for tag in ("Vertices", "LODs", "MaxBoneInfluences", "MorphTargets"):
        if tags.get(tag, "").isdigit():
            record[tag] = int(tags[tag])
    return record


def proportions(points):
    """Measure mesh-space joints. Target garment measurements are not bone spans."""
    if any(not math.isfinite(x) for p in points.values() for x in p):
        raise RuntimeError("Nonfinite reference pose")
    def span(a, b):
        return math.dist(points[a], points[b])
    def mid(bone):
        return [(x + y) / 2 for x, y in zip(points[bone + "_l"], points[bone + "_r"])]
    foot, ball = mid("foot"), mid("ball")
    dx, dy = ball[0]-foot[0], ball[1]-foot[1]
    if math.hypot(dx, dy) < 1 or not foot[2] < points["pelvis"][2] < points["neck_01"][2] < points["head"][2]:
        raise RuntimeError("Invalid Z-up reference pose")
    segments, arms, legs = {}, {}, {}
    for side in ("l", "r"):
        limb = dict(upper_arm=span("upperarm_"+side, "lowerarm_"+side),
                    forearm=span("lowerarm_"+side, "hand_"+side),
                    thigh=span("thigh_"+side, "calf_"+side),
                    shin=span("calf_"+side, "foot_"+side))
        if min(limb.values()) <= 0:
            raise RuntimeError("Degenerate limb on " + side)
        segments[side] = limb
        arms[side] = limb["upper_arm"] + limb["forearm"]
        legs[side] = limb["thigh"] + limb["shin"]
    return dict(forward_yaw_deg=math.degrees(math.atan2(dy, dx)), ankle_mid=foot,
                neck_to_head=span("neck_01", "head"), shoulder_pivots=span("upperarm_l", "upperarm_r"),
                shoulder_drop=mid("clavicle")[2]-mid("upperarm")[2], arms=arms, legs=legs,
                segments=segments, joints=points)


def reference_pose(mesh):
    reader = ue.get_editor_subsystem(ue.SkeletalMeshEditorSubsystem)
    points, rotations = {}, {}
    for name in sorted(BODY):
        transform = reader.get_reference_pose_bone_transform(mesh, name, True)
        p = transform.translation
        points[name] = [p.x, p.y, p.z]
        rotations[name] = reference_rotation(transform)
    return dict(proportions(points), rotations_xyzw=rotations)


def inspect_actor(role, path, *, measure=False):
    lib = ue.EditorAssetLibrary
    bp = lib.load_asset(path)
    sync = []
    hair_name = CAST[role].get("hair_component", "Hair")
    parts, grooms = components(bp, sync if measure else None, hair_name=hair_name if measure else None)
    primary = {name.lower(): name for name in parts if name.lower() in ("face", "body")}
    if len(primary) != 2:
        raise RuntimeError(f"Actor must expose Body and Face, got {list(parts)}")
    rows = {name: component_record(role, name, obj) for name, obj in parts.items()}
    body, face = (rows[primary[k]] for k in ("body", "face"))
    for row in (body, face):
        if not row["mesh"].startswith(folder(role) + "/") or not row["materials"]:
            raise RuntimeError("Unresolved or shared head/body " + row["mesh"])
        if row.get("MaxBoneInfluences") == 1:
            raise RuntimeError("Rigid character mesh " + row["mesh"])
    if face["mesh"] == body["mesh"]:
        raise RuntimeError("Expected separate rigged head and body")
    for row, required in ((body, BODY), (face, FACE)):
        component = parts[row["name"]]
        bone_names = {str(component.get_bone_name(i)).lower() for i in range(component.get_num_bones())}
        if required - bone_names:
            raise RuntimeError(f"Incomplete {row['name']} rig {sorted(required - bone_names)}")
    mesh = parts[body["name"]].get_skeletal_mesh_asset()
    body["skin"] = skin_stats(mesh)
    body["reference_cm"] = reference_pose(mesh)
    ref = body["reference_cm"]
    if measure:
        body["surface_cm"] = contact_surfaces(ue, mesh, ref["joints"])
    assigned = set()
    for garment, names in CAST[role].get("outfit_components", {}).items():
        for name in names if isinstance(names, list) else [names]:
            if name in assigned:
                raise RuntimeError("Repeated clothing component " + name)
            assigned.add(name)
            if name in parts and name not in primary.values():
                cloth = parts[name].get_skeletal_mesh_asset()
                rows[name]["skin"] = skin_stats(cloth, garment)
                rows[name]["fit"] = joint_fit(ue, cloth, garment, rows[name]["skin"],
                                              ref["joints"], ref["rotations_xyzw"])
                if measure and garment == "footwear" and rows[name]["fit"]["status"] == "aligned":
                    surface = contact_surfaces(ue, cloth, ref["joints"], footwear=True)
                    regions = rows[name]["skin"]["regions"]
                    if set(surface["feet"]) != {side for side, count in regions.items() if count}:
                        raise RuntimeError("Footwear surface does not match weighted sides on " + name)
                    rows[name]["surface_cm"] = surface
    # Keep the actor (face, groom, clothing and post-process rig), not a
    # stand-alone body mesh. Native assets use cm; the old 0.88 scale was for Table.
    record = authoring_record(role)
    if measure:
        from subject_lod import component_lods
        record["lod_templates"] = component_lods(ue, parts, rows, sync)
        # Some distant LODs use a baked groom on Face (e.g. HairWhiteAmount).
        record["face_pigment_slots"] = pigment_slots(parts[face["name"]])
    record.update(actor=lib.load_blueprint_class(path).get_path_name(), body_mesh=body["mesh"],
                  face_mesh=face["mesh"], parts=rows, scale=1, hand_bones=["hand_l", "hand_r"],
                  grooms=grooms, body_skeleton=body["skeleton"], skin=body["skin"]["status"])
    record["default_garment"] = any(
        "M_DG_bodyShape" in item["slot"] or "DefaultGarment" in item["material"]
        for row in rows.values() for item in row["materials"])
    if measure:
        from subject_skin import skin_report
        record["complexion"] = skin_report(ue, record["asset"], parts, body, face)
    record["review_motion"] = {}
    for phase, clip in PHASES.items():
        candidate = LOCOMOTION + clip
        if lib.does_asset_exist(candidate):
            animation = lib.load_asset(candidate)
            skel = animation.get_editor_property("skeleton") if isinstance(animation, ue.AnimSequence) else None
            if skel:
                record["review_motion"][phase] = dict(asset=candidate, seconds=animation.get_play_length(),
                    skeleton=skel.get_path_name(),
                    same_skeleton=skel.get_path_name() == body["skeleton"])
    return record


def verified_fit(part, row):
    """Only accept current, registered skin with a reference origin and axis for each joint."""
    if not part or not part["materials"] or part["skeleton"] != row["body_skeleton"]:
        return False
    fit = part.get("fit", {})
    return (part.get("skin", {}).get("status") == "read" and fit.get("status") == "aligned"
            and bool(fit.get("delta_cm")) and fit["delta_cm"].keys() == fit.get("delta_deg", {}).keys())


def game_parts(row):
    """Resolve configured components and project sequences. Cooking is verified separately."""
    role = row["role"]
    spec = CAST[role]
    problems = []
    if row["skin"] != "read":
        problems.append("unverified body weights")
    hair = row["grooms"].get(spec.get("hair_component", "Hair"))
    if not hair or not hair["binding"] or hair["target"] != row["face_mesh"]:
        problems.append("missing Hair binding to this Face")
    if row["default_garment"]:
        problems.append("default study garment")
    clothes, motions = {}, {}
    for item in ("outerwear", "trousers"):
        name = spec.get("outfit_components", {}).get(item)
        part = row["parts"].get(name)
        if (not verified_fit(part, row) or part["mesh"] in (row["body_mesh"], row["face_mesh"])
                or part.get("MaxBoneInfluences", 0) < 2):
            problems.append("unverified " + item)
        else:
            clothes[item] = name
    if len({row["parts"][name]["mesh"] for name in clothes.values()}) < len(clothes):
        problems.append("outerwear and trousers share one mesh")
    # A boot may be rigid at its own foot. Accept a paired mesh or separate
    # left/right pieces, never one boot referenced twice.
    shoes = spec.get("outfit_components", {}).get("footwear", [])
    shoes = [shoes] if isinstance(shoes, str) else shoes
    feet = set()
    used = {row["body_mesh"], row["face_mesh"], *(row["parts"][name]["mesh"] for name in clothes.values())}
    for name in shoes:
        part = row["parts"].get(name)
        if not verified_fit(part, row) or part["mesh"] in used:
            feet.clear()
            break
        used.add(part["mesh"])
        covered = {k for k, n in part.get("skin", {}).get("regions", {}).items() if n}
        if not covered or covered & feet:
            feet.clear()
            break
        feet.update(covered)
    if feet != {"l", "r"}:
        problems.append("unverified footwear")
    else:
        clothes["footwear"] = shoes
    for phase in PHASES:
        path = spec.get("game_motion", {}).get(phase, "")
        if not project_clip(path):
            problems.append("missing project motion " + phase)
            continue
        clip = ue.EditorAssetLibrary.load_asset(path)
        skeleton = clip.get_editor_property("skeleton") if isinstance(clip, ue.AnimSequence) else None
        if (not skeleton or skeleton.get_path_name() != row["body_skeleton"]
                or not clip.get_play_length() > 0 or not project_clip(clip.get_path_name())):
            problems.append("unusable project motion " + phase)
            continue
        motions[phase] = clip.get_path_name()
    if len(set(motions.values())) != len(motions):
        problems.append("reused sequence for distinct motion phases")
    return dict(issues=problems, clothing=clothes, motion=motions, hair=hair)


def project_clip(path):
    path = path.casefold()
    return path.startswith("/game/") and "/preview/" not in path and "/developers/" not in path


def bindings(roles, strict=False, *, measure=False):
    records = {}
    if strict and tuple(roles) not in (PAIR, FAMILY):
        raise ValueError("Expected the pair or the whole family")
    for role in roles:
        assembly = assemble(role, "Optimized", True)
        if not assembly["existing"] or len(assembly["actors"]) != 1:
            raise RuntimeError("Need a single assembled Actor in " + folder(role))
        row = inspect_actor(role, assembly["actors"][0], measure=measure)
        if not row["actor"].startswith(folder(role) + "/") or not row["actor"].endswith("_C"):
            raise RuntimeError("Actor outside character assembly " + row["actor"])
        row.update(measurements=assembly["body"], shape=assembly["shape"],
                   requested_items=assembly.get("requested_items", {}))
        row["game"] = game_parts(row)
        records[role] = row
    distinct_subjects(records)
    if strict:
        require_family(records)
    scope = ("family" if tuple(roles) == FAMILY else "pair") if strict else "study"
    return dict(schema=2, units="cm", up="Z", scope=scope, subjects=records)


def selection(command):
    role = role_arg(command)
    flags = [a.strip('"') for a in shlex.split(command, posix=False)]
    groups = {"-PineveilPair": PAIR, "-PineveilFamily": FAMILY}
    group = [a for a in flags if a.lower().startswith(("-pineveilpair", "-pineveilfamily"))]
    if group and (role or len(group) != 1 or group[0] not in groups):
        raise ValueError("Use one of -PineveilPair, -PineveilFamily or -PineveilRole")
    return (groups[group[0]], True) if group else ((role,) if role else tuple(CAST), False)


if __name__ == "__main__":
    command = ue.SystemLibrary.get_command_line()
    flags = [a.strip('"') for a in shlex.split(command, posix=False)]
    report = bindings(*selection(command), measure="-PineveilMeasureContacts" in flags)
    ue.log("PINEVEIL subject bindings " + json.dumps(report))
