"""Turn the kitchen-hutch profile using the Dusk bowl and dresser finish slots."""
import ast
from collections import Counter
import math
from pathlib import Path
import re
import unreal as ue
from fit_crockery import SOURCE, FINGERPRINT, select
from furniture_parts import publish, Q


def piece(target):
    def fit(name, mesh):
        china = target == "Plate"
        select("Bowl" if china else "Dresser")(name, mesh)
        colors = ue.GeometryScript_Materials
        # Selection leaves sparse IDs. Compact before reading face finishes.
        ue.GeometryScript_MeshRepair.compact_mesh(mesh)
        slots = Counter()
        for i in range(mesh.get_triangle_count()):
            material, valid = colors.get_triangle_material_id(mesh, i)
            if not valid:
                raise ValueError("Missing finish")
            slots[material] += 1
        slot = slots.most_common(1)[0][0]
        mesh.reset()
        options = ue.GeometryScriptPrimitiveOptions()
        primitives = ue.GeometryScript_Primitives
        if china:
            path = Path(__file__).resolve().parents[3]/"src/render/kitchen-hutch.js"
            profile = re.search(r"const plate=(\[\[.*?\]\])", path.read_text(encoding="utf-8"))
            outline = [ue.Vector2D(x,z) for x,z in ast.literal_eval(profile.group(1))]
            primitives.append_revolve_path(mesh, options, ue.Transform(), outline,
                                           ue.GeometryScriptRevolveOptions(), 64, False)
        else:
            # 23 cm wooden pair. Both ends of each tapered shaft touch the support.
            angle = math.degrees(math.acos(-.18/23))
            for side in (-.72, .72):
                pose = ue.Transform(location=ue.Vector(side,-11.5,.39), rotation=ue.Rotator(roll=angle))
                primitives.append_cone(mesh, options, pose, .39, .21, 23, 16, 1)
        colors.clear_material_i_ds(mesh, slot)
        vertices = [Q.get_vertex_position(mesh, i)[0] for i in range(Q.get_vertex_count(mesh))]
        extents = [[round(fn(getattr(p,k) for p in vertices), 3) for fn in (min,max)] for k in "xyz"]
        tris = mesh.get_triangle_count()
        if abs(extents[2][0])>.01 or abs(extents[1][0]+extents[1][1])>.02 or tris<100:
            raise ValueError(f"Bad support {target}: {extents}, {tris}")
        return dict(triangles=tris, bounds=extents, finish=slot)
    return fit


publish([(SOURCE, FINGERPRINT, "Crockery_"+key, piece(key)) for key in ("Plate", "Chopsticks")])
