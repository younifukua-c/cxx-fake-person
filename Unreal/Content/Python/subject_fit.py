"""Reference-pose fit, hand/foot surfaces and editable head LOD0 fitting curves.

The OBJ contains measurement polylines only. It has no faces, skin data or
materials and is not a replacement mesh. Retain project-local authoring use.
"""
from collections import Counter, defaultdict
import json
import math
from pathlib import Path

from subject_catalog import CAST


def _vertex_groups(ue, mesh):
    """Read vertex positions and dominant bones from the same editable LOD0 copy."""
    if not hasattr(ue, "GeometryScript_BoneWeights"):
        raise RuntimeError("Contact measurements require the editor GeometryScripting bone weight API")
    dynamic = ue.DynamicMesh()
    _, result = ue.GeometryScript_AssetUtils.copy_mesh_from_skeletal_mesh(
        mesh, dynamic, ue.GeometryScriptCopyMeshFromAssetOptions(), ue.GeometryScriptMeshReadLOD())
    queries, weights = ue.GeometryScript_MeshQueries, ue.GeometryScript_BoneWeights
    if result != ue.GeometryScriptOutcomePins.SUCCESS or queries.get_has_vertex_id_gaps(dynamic):
        raise RuntimeError("Need a readable contiguous skeletal LOD0")
    _, bones = weights.get_all_bones_info(dynamic)
    names = {bone.index: str(bone.name).lower() for bone in bones}
    if not names:
        raise RuntimeError("No bone table on the extracted LOD0")
    for index in range(queries.get_vertex_count(dynamic)):
        _, influence, valid = weights.get_largest_vertex_bone_weight(dynamic, index)
        if not valid or influence.bone_index not in names or not 0 < influence.weight <= 1:
            raise RuntimeError("Missing vertex binding on " + mesh.get_path_name())
        name = names[influence.bone_index]
        if not name.startswith(("hand_", "thumb_", "index_", "middle_", "ring_", "pinky_",
                                "foot_", "ball_", "toe_")):
            continue
        p, valid = queries.get_vertex_position(dynamic, index)
        if not valid or not all(map(math.isfinite, (p.x,p.y,p.z))):
            raise RuntimeError("Missing contact vertex on " + mesh.get_path_name())
        yield name, (p.x,p.y,p.z)


def _axis(a, b):
    length = math.dist(a,b)
    if length < .001 or not math.isfinite(length):
        raise ValueError("Degenerate contact axis")
    return tuple((y-x)/length for x,y in zip(a,b))


def _dot(a,b):
    return math.fsum(x*y for x,y in zip(a,b))


def _bounds(values):
    if not values or not all(map(math.isfinite, values)):
        raise ValueError("Missing surface samples")
    return [min(values), max(values)]


def contact_surfaces(ue, mesh, joints, *, footwear=False):
    """Independent L/R reference surfaces in cm. Never substitute joint span for skin."""
    groups = defaultdict(list)
    for bone, point in _vertex_groups(ue,mesh):
        part, _, side = bone.rpartition("_")
        if side in ("l","r"):
            region = "foot" if part.startswith(("foot","ball","toe")) else "hand"
            groups[region,side].append((part,point))
    result = dict(mesh=mesh.get_path_name(), source_lod=0, hands={}, feet={})
    for side in ("l","r"):
        def joint(name):
            return joints[name+"_"+side]
        if not footwear:
            wrist, middle = joint("hand"), joint("middle_01")
            along = _axis(wrist,middle)
            palm_length = math.dist(wrist,middle)
            across = _axis(joint("pinky_01"),joint("index_01"))
            skew = _dot(across,along)
            lateral = _axis((0,0,0), [x-y*skew for x,y in zip(across,along)])
            palm, fingers = [], []
            for name,p in groups["hand",side]:
                delta = [x-y for x,y in zip(p,wrist)]
                depth = _dot(delta,along)
                if 0 <= depth <= palm_length and not name.startswith("thumb"):
                    palm.append(_dot(delta,lateral))
                if name.startswith(("index","middle","ring","pinky")):
                    fingers.append(depth)
            lo,hi = _bounds(palm)
            if hi-lo < .001 or not fingers or max(fingers) <= palm_length:
                raise ValueError("Missing finger surface on "+side)
            result["hands"][side] = dict(wrist_to_tip=max(fingers), palm_width=hi-lo,
                knuckle_span=math.dist(joint("pinky_01"),joint("index_01")), palm_bounds=[lo,hi])
        points = [p for _,p in groups["foot",side]]
        if not points and footwear:
            continue  # A separate left or right shoe is valid.
        if not points:
            raise ValueError("Missing foot surface on "+side)
        ankle = joint("foot")
        forward = _axis(ankle[:2],joint("ball")[:2])
        lateral = (-forward[1],forward[0])
        floor = min(p[2] for p in points)
        # Keep the same 0.08 cm ground band as ue-foot-contact.mjs. This
        # patch is not the full outsole and does not imply a load or friction.
        if floor >= ankle[2]:
            raise ValueError("Missing underside on "+side)
        surface = [(x-ankle[0], y-ankle[1]) for x,y,z in points]
        patch = [p for p, xyz in zip(surface, points) if xyz[2]-floor <= .08]
        # Separately record the full projected envelope. A single lowest
        # vertex does not establish the length or width of the entire shoe.
        result["feet"][side] = dict(ankle_to_floor=ankle[2]-floor, floor_z=floor,
            surface_along=_bounds([_dot(p,forward) for p in surface]),
            surface_across=_bounds([_dot(p,lateral) for p in surface]),
            patch_samples=len(patch), patch_along=_bounds([_dot(p,forward) for p in patch]),
            patch_across=_bounds([_dot(p,lateral) for p in patch]))
    if not result["feet"]:
        raise ValueError("No reference sole")
    return result


def reference_rotation(transform):
    scale = transform.scale3d
    if not math.dist((scale.x, scale.y, scale.z), (1,1,1)) < .001:
        raise ValueError("Expected unscaled reference joints")
    rotation = transform.rotation
    xyzw = (rotation.x, rotation.y, rotation.z, rotation.w)
    norm = math.hypot(*xyzw)
    if not math.isfinite(norm) or abs(norm-1) > .001:
        raise ValueError("Invalid reference rotation")
    return tuple(x/norm for x in xyzw)


def joint_fit(ue, mesh, garment, skin, joints, rotations=None):
    """A matching skeleton name alone does not establish a matching bind pose."""
    if skin["status"] != "read":
        return {"status": "no_weights"}
    sides = ("l", "r")
    if garment == "outerwear":
        core, limb = ["neck_01", "spine_03"], ("clavicle", "upperarm", "lowerarm", "hand")
    elif garment == "trousers":
        core, limb = ["pelvis"], ("thigh", "calf", "foot")
    elif garment == "footwear":
        core, limb = [], ("foot", "ball")
        sides = [side for side in sides if skin["regions"][side]]
    else:
        raise ValueError("Unexpected garment " + garment)
    bones = core + [part+"_"+side for side in sides for part in limb]
    reader = ue.get_editor_subsystem(ue.SkeletalMeshEditorSubsystem)
    distances, angles = {}, {}
    for bone in bones:
        transform = reader.get_reference_pose_bone_transform(mesh, bone, True)
        pos = transform.translation
        delta = math.dist(joints[bone], (pos.x, pos.y, pos.z))
        if not math.isfinite(delta):
            raise ValueError("Invalid bind position for " + bone)
        distances[bone] = delta
        if rotations is not None:
            # q and -q describe the same frame. Use component-space axes on both meshes.
            actual = reference_rotation(transform)
            expected = rotations[bone]
            if not math.isclose(math.hypot(*expected), 1, abs_tol=1e-6):
                raise ValueError("Invalid body rotation for " + bone)
            dot = math.fsum(x*y for x,y in zip(actual, expected, strict=True))
            angles[bone] = math.degrees(2*math.acos(min(1, abs(dot))))
    # Match the bind registration tolerances in subject_motion.check_bind.
    angular_limit = math.degrees(2*math.acos(1-1e-6))
    aligned = distances and max(distances.values()) < .1 and angles and max(angles.values()) <= angular_limit
    return dict(status="aligned" if aligned else "check_fit", delta_cm=distances, delta_deg=angles)


def loop(edges, start):
    graph = defaultdict(list)
    for a, b in edges:
        graph[a].append(b)
        graph[b].append(a)
    order, seen = [], set()
    node = start
    while node not in seen:
        seen.add(node)
        order.append(node)
        if len(graph[node]) != 2:
            raise ValueError("Open or branching collar edge")
        a, b = graph[node]
        node = b if len(order) > 1 and a == order[-2] else a
    if node != start or len(order) < 3:
        raise ValueError("Invalid neck contour")
    return order


def section(points, triangles, height):
    # A crossed edge has the same vertex ids in its two adjacent triangles.
    # Use these ids for continuity, never a guessed weld radius.
    hits, edges = {}, []
    for a, b, c in triangles:
        if (points[a][2] < height) == (points[b][2] < height) == (points[c][2] < height):
            continue
        crossing = []
        for u, v in ((a,b), (b,c), (c,a)):
            p, q = points[u], points[v]
            if (p[2] < height) == (q[2] < height):
                continue
            key = min(u,v), max(u,v)
            t = (height-p[2])/(q[2]-p[2])
            hits[key] = tuple(x+t*(y-x) for x, y in zip(p, q))
            crossing.append(key)
        edges.append(crossing)
    if not hits:
        raise ValueError("Empty collar section")
    order = loop(edges, min(hits, key=lambda key: hits[key][0]))
    if len(order) != len(hits):
        raise ValueError("Section intersects another surface. Inspect head topology.")
    return [hits[i] for i in order]


def fitting_curves(points, faces):
    if len(faces)%3 or not points or not faces or min(faces)<0 or max(faces)>=len(points):
        raise ValueError("Expected indexed LOD0 triangles")
    if any(len(v) != 3 or not all(map(math.isfinite, v)) for v in points):
        raise ValueError("Invalid reference coordinates")
    triangles = list(zip(faces[::3],faces[1::3],faces[2::3]))
    counts = Counter((min(u,v),max(u,v)) for a,b,c in triangles for u,v in ((a,b),(b,c),(c,a)))
    border = [edge for edge, n in counts.items() if n == 1]
    low = min(range(len(points)), key=lambda i: points[i][2])
    seam = [points[i] for i in loop(border, low)]
    top = max(p[2] for p in seam)
    if not 20 < max(p[2] for p in points)-top < 38:
        raise ValueError("Expected an upright head with its own neck seam in cm")
    curves = {"head_body_seam": seam}
    for mm in (5, 25, 45, 65):
        curves[f"collar_plus_{mm}mm"] = section(points, triangles, top+mm/10)
    return curves


def measures(ring):
    return dict(vertices=len(ring), perimeter_cm=round(math.fsum(
        math.dist(a,b) for a,b in zip(ring, ring[1:]+ring[:1])), 3),
        bounds_cm=[[round(min(axis),3),round(max(axis),3)] for axis in zip(*ring)])


def export_guide(role, saved, output):
    name = CAST[role]["asset"]
    path = saved / (name+"-preview.json")
    data = json.loads(path.read_text(encoding="utf8"))
    curves = fitting_curves(data["points"], data["faces"])
    lines = ["# UE editable preview in cm, Z up. Fitting reference only.", "o "+name]
    index = 1
    for group, ring in curves.items():
        lines.append("g "+group)
        lines.extend("v %.6f %.6f %.6f"%tuple(p) for p in ring)
        lines.append("l "+" ".join(map(str,range(index,index+len(ring))))+" "+str(index))
        index += len(ring)
    destination = output / (name+"-collar.obj")
    output.mkdir(exist_ok=True, parents=True)
    text = "\n".join(lines)+"\n"
    if destination.exists():
        if destination.read_text(encoding="ascii") != text:
            raise FileExistsError("Keep the previous fit for comparison: "+str(destination))
    else:
        with destination.open("x", encoding="ascii") as file:
            file.write(text)
    return {k:measures(v) for k,v in curves.items()}


if __name__ == "__main__":
    import argparse
    cli = argparse.ArgumentParser()
    cli.add_argument("role", choices=CAST)
    cli.add_argument("output", type=Path)
    cli.add_argument("--saved", type=Path, default=Path(__file__).resolve().parents[2]/"Saved")
    args = cli.parse_args()
    print(json.dumps(export_guide(args.role, args.saved, args.output)))
