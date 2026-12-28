"""Build the project's household rack and removable tools in centimetres."""
import json
import math
import unreal as ue
from fit_crockery import SOURCE, FINGERPRINT
from furniture_parts import Q, OUTPUT, publish

parts = json.loads((OUTPUT/"cleaning.json").read_text(encoding="utf-8"))


def assemble(key):
    def fit(name, mesh):
        # Preserve material assignments by stock class, not by instance.
        # Shaft, ferrules, natural broom corn and pale mop yarn are separate.
        scale = .82
        mesh.reset()
        colors = ue.GeometryScript_Materials
        options = ue.GeometryScriptPrimitiveOptions()
        slots = {"99613a":1, "774327":2, "393633":0, "ac783e":2}
        for start, end, radius, tint in parts[key]:
            a = ue.Vector(*(v*scale for v in start))
            b = ue.Vector(*(v*scale for v in end))
            length = math.dist(start,end)*scale
            frame = ue.Transform(location=a, rotation=ue.MathLibrary.make_rot_from_z(b-a))
            before = mesh.get_triangle_count()
            ue.GeometryScript_Primitives.append_cylinder(mesh, options, frame, radius*scale, length, 10)
            colors.enable_material_i_ds(mesh)
            slot = slots.get(tint, 6 if key == "Mop" else 2 if tint in ("643e28","81572c","967247") else 1)
            for i in range(before, mesh.get_triangle_count()):
                colors.set_triangle_material_id(mesh, i, slot, True)
        pts = [Q.get_vertex_position(mesh, i)[0] for i in range(Q.get_vertex_count(mesh))]
        low = min(p.z for p in pts)
        for i,p in enumerate(pts):
            ue.GeometryScript_MeshEdits.set_vertex_position(mesh, i, ue.Vector(p.x,p.y,p.z-low), True)
        sizes = [[round(fn(getattr(p,k) for p in pts), 3) for fn in (min,max)] for k in "xyz"]
        height = sizes[2][1]-low
        if not 116 < height < 144 or len(parts[key])*36 > mesh.get_triangle_count():
            raise ValueError(f"Tool envelope changed {key} {height}, {sizes}")
        return dict(rods=len(parts[key]), triangles=mesh.get_triangle_count(), raw=sizes, height=height)
    return fit


publish([(SOURCE,FINGERPRINT,"Cleaning_"+k,assemble(k)) for k in ("Stand","Broom","Mop")])
