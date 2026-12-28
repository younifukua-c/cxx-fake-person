"""Query the fitted room assets with UE collision in the transient Dusk world."""
import ctypes
import math
import unreal as ue


def install(world, actors, tagged, chair):
    def surface(name, x, y, z):
        other = [a for a in actors if a != tagged[name]]
        return bool(ue.SystemLibrary.line_trace_single(world, ue.Vector(x, y, z+.4),
            ue.Vector(x, y, z-.4), ue.TraceTypeQuery.TRACE_TYPE_QUERY1, True, other,
            ue.DrawDebugTrace.NONE, False))

    east = tagged["dining_east"]
    east.add_actor_world_offset(ue.Vector(*chair["delta"], 0), False, True)
    if abs(math.hypot(*chair["delta"])-28) > .01 or not surface("dining_east", *chair["pan"], 46):
        raise RuntimeError(f"Seat moved off its pan: {chair}")
    result = {}
    for name, x, y, u, v, w, faces in (
            ("Main_bedroom",139.353228,477.646065,.957561868,-.288227806,140,27320),
            ("Second_bedroom",882,387,.771281175,-.636494579,80,19088)):
        asset = ue.load_object(None, "/Game/Pineveil/Daily/Furniture/Fitted_"+name+".Fitted_"+name)
        if not asset or asset.get_num_triangles(0) != faces:
            raise RuntimeError("Missing full room mesh "+name)
        comp = tagged[name].static_mesh_component
        comp.set_mobility(ue.ComponentMobility.MOVABLE)
        comp.set_static_mesh(asset)
        if comp.static_mesh != asset:
            raise RuntimeError("Unable to mount "+name)
        def test(side, along):
            return surface(name, x+side*u-along*v, y+side*v+along*u, 49)
        missing = [(a,b) for a in (1, w*.25, w*.5, w*.75, w-1)
                   for b in (1, 12, 50, 100, 150, 188, 199) if not test(a,b)]
        if missing or test(w/2, 210):
            raise RuntimeError(f"Mattress query {name} {missing}")
        result[name] = dict(samples=35, size=[w,200], height=49, faces=faces)
    return result


def previous_slots(contract, world, actors, tagged, old, before, sweep, survey):
    moved = [tagged[k] for k in ("Main_bedroom", "Second_bedroom", "dining_east", "dining_near")]
    ignored = [a for a in actors if a not in moved]
    scalar = ctypes.c_float
    @type(sweep)
    def covered(x, y, *_):
        p = ue.Vector(x, y, survey["height"])
        return bool(ue.SystemLibrary.capsule_trace_single(world, p, p, survey["radius"], 82,
            ue.TraceTypeQuery.TRACE_TYPE_QUERY1, True, ignored, ue.DrawDebugTrace.NONE, False))
    restore = contract.SceneFurnitureSlot
    restore.argtypes = (scalar, scalar, type(sweep), ctypes.POINTER(scalar))
    results = []
    for (x,y), free in zip(old, before):
        out = (scalar*2)()
        if not free or contract.SceneClear(x,y,x,y,0) or not restore(x,y,covered,out):
            raise RuntimeError(f"Old floor migration {x},{y} before={before} new={contract.SceneClear(x,y,x,y,0)}")
        if not 0 < math.dist(out[:],(x,y)) <= 88.01:
            raise RuntimeError(f"Unexpected furniture correction {out[:]}")
        results.append(dict(old=[x,y], restored=out[:]))
    return results
