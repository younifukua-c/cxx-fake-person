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
    moved = [tagged[k] for k in ("Main_bedroom", "Second_bedroom", "dining_east", "dining_near", "Landing")]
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


def dresser(contract, world, actors, tagged, sweep):
    meshes = {}
    for key, faces in (("Utility",7048), ("Dresser",168), ("Bowl",320)):
        name = "Crockery_"+key
        mesh = ue.load_object(None, "/Game/Pineveil/Daily/Furniture/"+name+"."+name)
        if not mesh or mesh.get_num_triangles(0) != faces:
            raise RuntimeError("Incomplete crockery mesh "+name)
        meshes[key] = mesh
    # Reuse the retired rail actor only in this transient -game world.
    # The controller creates a separate actor at the same transform.
    point = (ctypes.c_float*12)()
    contract.SceneDresser.restype = None
    contract.SceneDresser(0, point)
    x, y, u, v = point[:4]
    cabinet = tagged["Landing"]
    for key, obj in (("Utility",tagged["Store_shelves"]), ("Dresser",cabinet)):
        part = obj.static_mesh_component
        part.set_mobility(ue.ComponentMobility.MOVABLE)
        part.set_static_mesh(meshes[key])
        if part.static_mesh != meshes[key]:
            raise RuntimeError("Missing "+key)
    cabinet.set_actor_scale3d(ue.Vector(1,1,1))
    cabinet.set_actor_location_and_rotation(ue.Vector(x,y,0),
        ue.Rotator(yaw=math.degrees(math.atan2(v,u))), False, True)
    part.set_collision_enabled(ue.CollisionEnabled.QUERY_ONLY)
    sweep.invalidate()
    def contact(holder, a, b, z):
        ignored = [e for e in actors if e != holder]
        for dx, dy in ((0,0), (5,0), (-5,0), (0,5), (0,-5)):
            if not ue.SystemLibrary.line_trace_single(world, ue.Vector(a+dx,b+dy,z+.4),
                    ue.Vector(a+dx,b+dy,z-.4), ue.TraceTypeQuery.TRACE_TYPE_QUERY1, True,
                    ignored, ue.DrawDebugTrace.NONE, False):
                raise RuntimeError(f"No support at {a+dx},{b+dy},{z}")
    contact(tagged["dining"], *point[9:12])
    for i in range(8):
        contract.SceneDresser(i, point)
        contact(cabinet, *point[4:7])
        sx, sy = point[7:9]
        if not contract.SceneClear(sx,sy,sx,sy,0):
            raise RuntimeError(f"Blocked shelf {i} at {sx},{sy}")
    if contract.SceneClear(x,y,x,y,0):
        raise RuntimeError("Cabinet is not solid")
    return dict(base=[x,y], shelfSupports=40, tableSupports=5, stands=4)


def walk_dishes(drive, state):
    drive(1)
    drive(18)
    drive()
    drive(8)
    if state[49] or state[50] != -1:
        raise RuntimeError("Remote dish pickup")
    path = []
    for op, site in ((18,1),(19,2),(18,1),(21,3),(18,1),(20,0)):
        drive(op)
        for ticks in range(200):
            drive()
            if state[49] == site:
                break
        if state[49]!=site or state[50]!=(24 if site==1 else -1):
            raise RuntimeError(f"Dish transition {op} to {site} failed {state[:2]}, {state[49:]}")
        if site==3 and abs(state[51]-34)>.1:
            raise RuntimeError(f"Player is standing on the bowl {state[51]}")
        path.append(dict(site=site, steps=ticks+1, feet=state[:2], clearance=state[51] if site==3 else None))
        drive(6)
        drive(7)
        if state[49]!=site or state[50]!=(24 if site==1 else -1) or state[:2]!=path[-1]["feet"]:
            raise RuntimeError(f"Dish reload {site} failed")
    return path


def reach_stacks(drive, state):
    seen = []
    for stack in range(8):
        drive(1)
        drive(30+stack)
        for _ in range(200):
            drive()
            if state[50]>=0:
                break
        item = int(state[50])
        if item!=max(range(stack,31,8)):
            raise RuntimeError(f"Stack {stack} incorrect top {item}")
        seen.append(item)
        drive(38)
        drive()
        if state[50]!=-1:
            raise RuntimeError(f"Failed to replace {item}")
    return seen
