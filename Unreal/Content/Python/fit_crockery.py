"""Remove the crockery from Dusk's utility wall. Reuse its joinery and one bowl mesh."""
import unreal as ue
from furniture_parts import Q, groups, publish

SOURCE = "Store_shelves"
FINGERPRINT = "bf59a4cebe45255d627016bdd0032afa1091e999c2c288599d27bc7ae80a72c5"


def select(target):
    def fit(name, mesh):
        points = []
        for i in range(Q.get_vertex_count(mesh)):
            p, valid = Q.get_vertex_position(mesh, i)
            if not valid:
                raise ValueError("Vertex gap "+name)
            x, y = p.x-232.9, p.y-1329.85
            points.append((.9354*x-.3537*y, .3537*x+.9354*y, p.z))
        chosen = {}
        bowls = boards = 0
        for part in groups(mesh, points, weld=True):
            a, b, h = map(min, zip(*(points[i] for i in part)))
            r, f, z = map(max, zip(*(points[i] for i in part)))
            bowl = 17.3 < r-a < 17.8 and 17.3 < f-b < 17.8 and abs(z-h-6.832) < .01
            board = (a >= -83 and r <= 83 and b >= -18.5 and f <= 18.5
                     and (r-a > 145 or (z-h > 138 and f-b > 28)))
            if bowl:
                bowls += 1
            if board:
                boards += 1
            if target == "Utility" and not bowl:
                chosen.update((i,None) for i in part)
            if target == "Dresser" and board:
                for i in part:
                    x,y,t = points[i]
                    chosen[i] = ue.Vector(x*.63, y, t)
            if target == "Bowl" and bowl and bowls == 1:
                for i in part:
                    x,y,t = points[i]
                    chosen[i] = ue.Vector(x-(a+r)*.5, y-(b+f)*.5, t-h)
        if bowls != 31 or boards != 14:
            raise ValueError(f"Inspect {name}: {bowls} bowls, {boards} boards")
        # The turned pottery ends in coincident vertices on its axis.
        # Only those repeated-point triangles may disappear from render LOD0.
        zero = 0
        for i in range(mesh.get_triangle_count()):
            t, valid = Q.get_triangle_indices(mesh, i)
            if valid and all(j in chosen for j in (t.x, t.y, t.z)):
                if len({points[t.x], points[t.y], points[t.z]}) < 3:
                    zero += 1
        edits = ue.GeometryScript_MeshEdits
        for i in reversed(range(len(points))):
            if i not in chosen:
                edits.delete_vertex_from_mesh(mesh, i, True)
            elif chosen[i] is not None:
                edits.set_vertex_position(mesh, i, chosen[i], True)
        count = mesh.get_triangle_count()
        if target == "Bowl" and count != 360 or target == "Dresser" and count != 14*12:
            raise ValueError(f"Incomplete {target}: {count}")
        return dict(triangles=count, coincident=zero, bowls=bowls, boards=boards)
    return fit


if __name__ == "__main__":
    publish([(SOURCE, FINGERPRINT, "Crockery_"+key, select(key)) for key in ("Bowl", "Dresser", "Utility")])
