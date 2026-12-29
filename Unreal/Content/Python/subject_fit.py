"""Character-specific fitting curves from UE's own editable LOD0 head export.

The OBJ contains measurement polylines only. It has no faces, skin data or
materials and is not a replacement mesh. Retain project-local authoring use.
"""
from collections import Counter, defaultdict
import json
import math
from pathlib import Path

from subject_catalog import CAST


def joint_fit(ue, mesh, garment, skin, joints):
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
    distances = {}
    for bone in bones:
        pos = reader.get_reference_pose_bone_transform(mesh, bone, True).translation
        delta = math.dist(joints[bone], (pos.x, pos.y, pos.z))
        if not math.isfinite(delta):
            raise ValueError("Invalid bind position for " + bone)
        distances[bone] = delta
    # Registration tolerance for supposedly identical joints, not cloth ease.
    aligned = distances and max(distances.values()) <= .1
    return dict(status="aligned" if aligned else "check_fit", delta_cm=distances)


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
