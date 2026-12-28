"""Open the utility aisle without scaling the panels, posts or changing the Dusk map."""
import unreal as ue
from furniture_parts import Q, groups, publish


def shorten(name, mesh):
    # The low partition has 19 panels, two posts and seven continuous rails.
    u, v = .66098293, .75040093
    points = []
    for i in range(Q.get_vertex_count(mesh)):
        p, valid = Q.get_vertex_position(mesh, i)
        if not valid:
            raise ValueError("Vertex gap "+name)
        points.append((p.x, p.y, p.z))
    along = [(x-321.92748)*u+(y-1274.06558)*v for x,y,z in points]
    removed, shifted = set(), set()
    panels = posts = rails = 0
    for part in groups(mesh, points, weld=True):
        near, far = min(along[i] for i in part), max(along[i] for i in part)
        if far-near > 200:
            rails += 1
            shifted.update(i for i in part if along[i]>200)
        elif far-near < 10:
            posts += 1
            if near>200:
                shifted.update(part)
        elif 10.5 < far-near < 11:
            panels += 1
            if near>148:
                removed.update(part)
        else:
            raise ValueError(f"Unexpected part {near} to {far}")
    if (panels, posts, rails)!=(19,2,7) or removed & shifted:
        raise ValueError(f"Check partition {panels}, {posts}, {rails}")
    delta = 6*209.39/19
    edits = ue.GeometryScript_MeshEdits
    for i in reversed(range(len(points))):
        if i in removed:
            edits.delete_vertex_from_mesh(mesh, i, True)
        if i in shifted:
            x, y, z = points[i]
            edits.set_vertex_position(mesh, i, ue.Vector(x-delta*u, y-delta*v, z), True)
    if mesh.get_triangle_count()!=22*12:
        raise ValueError("Unexpected stile count")
    return dict(triangles=mesh.get_triangle_count(), retained=13, shortened_cm=delta)


publish([("Store_partition","1a8228eaccc2b5e5fc269f239bf290a9cfba7e6720e8217cbfb5dd352dd55787",
          "Fitted_Store_partition",shorten)])
