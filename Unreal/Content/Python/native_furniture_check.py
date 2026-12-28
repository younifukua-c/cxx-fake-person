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
    moved = [tagged[k] for k in ("Main_bedroom", "Second_bedroom", "dining_east", "dining_near", "Landing", "crate")]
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
    for key, faces in (("Utility",7048), ("Dresser",168), ("Bowl",320), ("Plate",768), ("Chopsticks",192)):
        name = "Crockery_"+key
        mesh = ue.load_object(None, "/Game/Pineveil/Daily/Furniture/"+name+"."+name)
        if not mesh or mesh.get_num_triangles(0) != faces:
            raise RuntimeError("Incomplete crockery mesh "+name)
        meshes[key] = mesh
    trimmed = ue.load_asset("/Game/Pineveil/Daily/Furniture/Fitted_Store_partition")
    if not trimmed or trimmed.get_num_triangles(0)!=264:
        raise RuntimeError("Utility divider not fitted")
    part = tagged["Store_partition"].static_mesh_component
    part.set_mobility(ue.ComponentMobility.MOVABLE)
    part.set_static_mesh(trimmed)
    if part.static_mesh!=trimmed:
        raise RuntimeError("Utility divider not installed")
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
    contract.SceneSetting.restype = None
    for index in range(2):
        contract.SceneSetting(index,point)
        for surface, start in ((cabinet,0),(tagged["dining"],5)):
            a,b,z,ux,uy = point[start:start+5]
            contact(surface,a,b,z)
            for dx in (-.72,.72) if index else (-4,4):
                for dy in (-11,11) if index else (-4,4):
                    tip=ue.Vector(a+dx*ux-dy*uy,b+dx*uy+dy*ux,z)
                    rise=ue.Vector(0,0,.4)
                    if not ue.SystemLibrary.line_trace_single(world,tip+rise,tip-rise,
                        ue.TraceTypeQuery.TRACE_TYPE_QUERY1,True,[o for o in actors if o!=surface],
                        ue.DrawDebugTrace.NONE,False):
                        raise RuntimeError(f"Unsupported edge {index} {tip}")
    spot = (ctypes.c_float*7)()
    contract.ScenePlan.restype = None
    contract.ScenePlan(spot)
    chest=tagged["crate"]
    chest.static_mesh_component.set_mobility(ue.ComponentMobility.MOVABLE)
    chest.add_actor_world_offset(ue.Vector(spot[5],spot[6],0),False,True)
    sweep.invalidate()
    contact(tagged["Store_shelves"], *spot[:3])
    if not contract.SceneClear(*spot[3:5], *spot[3:5], 0):
        raise RuntimeError(f"Blocked plan shelf {spot[:]}")
    for i in range(8):
        contract.SceneDresser(i, point)
        contact(cabinet, *point[4:7])
        sx, sy = point[7:9]
        if not contract.SceneClear(sx,sy,sx,sy,0):
            raise RuntimeError(f"Blocked shelf {i} at {sx},{sy}")
    if contract.SceneClear(x,y,x,y,0):
        raise RuntimeError("Cabinet is not solid")
    return dict(base=[x,y], shelfSupports=40, tableSupports=5, stands=4, crate=spot[5:], plan=spot[:5])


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


def walk_setting(drive, state):
    drive(1)
    moves=[]
    # Put both down together. Move one at a time without displacing the other.
    spots=[0,0]
    for i,target in ((0,2),(1,2),(0,3),(0,0),(1,3),(1,0)):
        for op,place in ((40+i,1),({2:42,3:43,0:38}[target],target)):
            drive(op)
            spots[i]=place
            for tick in range(200):
                drive()
                if state[54+i]==place:
                    break
            expected=32+i if place==1 else -1
            if state[54:56]!=spots or state[50]!=expected:
                raise RuntimeError(f"Setting op {op}, wanted {spots}: {state[:2]} {state[49:]}")
            before=state[:2]+state[49:]
            drive(6)
            drive(7)
            if state[:2]+state[49:]!=before:
                raise RuntimeError("Place setting changed after reload")
            moves.append(dict(sites=spots[:],steps=tick+1,feet=state[:2]))
    return moves


def check_aisle(contract, world, tagged, actors, survey):
    result=[]
    edges=[(816,1177),(515,1394),(448,1437),(397,1435),(300.01,1351.076)]
    for a,b in zip(edges,edges[1:]):
        blocked=[]
        if not contract.SceneClear(*a,*b,0):
            for name,part in tagged.items():
                if name in ("Cloudbreak", "AutumnSky"): continue
                if ue.SystemLibrary.capsule_trace_single(world,ue.Vector(*a,survey["height"]),
                        ue.Vector(*b,survey["height"]),survey["radius"],82,
                        ue.TraceTypeQuery.TRACE_TYPE_QUERY1,True,[x for x in actors if x!=part],ue.DrawDebugTrace.NONE,False):
                    blocked.append(name)
        result.append(dict(a=a,b=b,blocked=blocked,clear=contract.SceneClear(*a,*b,0)))
    return result


def walk_plan(drive, state):
    drive(1)
    moves = []
    for op, target in ((22, 1), (23, 3), (22, 1), (24, 0)):
        drive(op)
        for tick in range(200):
            drive()
            if state[52] == target:
                break
        if state[52]!=target or bool(state[53])!=(target==1) or state[50]!=(31 if target==1 else -1):
            raise RuntimeError(f"Drawing action {op} at {state[:2]} failed {state[49:]}")
        before = state[:2] + state[49:]
        drive(6)
        drive(7)
        if state[:2] + state[49:] != before:
            raise RuntimeError(f"Drawing reload {op} failed")
        moves.append(dict(site=target, feet=state[:2], steps=tick+1, readable=bool(state[53])))
    return moves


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
