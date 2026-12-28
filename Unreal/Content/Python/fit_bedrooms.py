"""Author two new Dusk room derivatives from original Static Mesh assets, offline only."""
import math
import unreal as ue
from furniture_parts import Q, groups, publish

SPECS = {
    "Main_bedroom": ("1e0278ffbb60131e23765b79eda64ebad6b633e85a870da82fa678c1aaf9df25",
                     (139.353228, 477.646065), (.957561868, -.288227806), 122.4, 140.0),
    "Second_bedroom": ("999756afe85e1e85a0fc0d27b1046389783de61272621ec8bf6cb386b891a3f0",
                       (865.345573, 356.831717), (.958597995, -.284762854), 74.4, 80.0)
}


def fit(name, mesh, detached=False):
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
        if not (frame or quilt or (table and not detached)):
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
    if detached:
        for i in reversed(range(len(local))):
            if i not in changed:
                ue.GeometryScript_MeshEdits.delete_vertex_from_mesh(mesh, i, True)
    for i, position in changed.items():
        _, ok = ue.GeometryScript_MeshEdits.set_vertex_position(mesh, i, position, True)
        if not ok:
            raise ValueError(f"Vertex write rejected {i}")
    return dict(vertices=len(local), changed=len(changed), head=[hx, hy], across=[u, v], width=desired,
                length=200, height=49, triangles=mesh.get_triangle_count())


if __name__ == "__main__":
    publish([(name, spec[0], "Fitted_"+name, fit) for name, spec in SPECS.items()])
