"""Query the imported Dusk collision, including the in-game dining layout."""
import ctypes
import math
from functools import lru_cache
import unreal as ue


def bind(contract, state, tagged, world, actors, masks):
    scalar = ctypes.c_float
    signature = ctypes.CFUNCTYPE(ctypes.c_int, scalar, scalar, scalar, scalar)
    trace = ue.TraceTypeQuery.TRACE_TYPE_QUERY1
    debug = ue.DrawDebugTrace.NONE
    errors = []
    kind = contract.SceneSupport
    kind.argtypes = (scalar, scalar)
    interval = contract.SceneNear
    interval.argtypes = (scalar, scalar)

    @lru_cache(maxsize=8192)
    def support(x, y):
        side = kind(x, y)
        # Only the bounds of the new sill board are available in the
        # uncooked level. The staged controller checks its actual collision.
        if side == 2:
            return True
        keys = ("Entry_porch", "Courtyard_setts", "Estate_soil") if side else ("Oak_floor", "Tiled_floor")
        return any(ue.SystemLibrary.line_trace_single(world, ue.Vector(x,y,24), ue.Vector(x,y,-41),
                   trace, True, masks[key], debug, False) for key in keys)

    @lru_cache(maxsize=8192)
    def free(x, y, u, v):
        a, b = ue.Vector(x, y, height), ue.Vector(u, v, height)
        if not support(u, v) or ue.SystemLibrary.capsule_trace_single(
                world, a, b, radius, half, trace, True, [], debug, False):
            return False
        length = math.hypot(u-x,v-y)
        at = interval(x, y)
        while at < length:
            px, py = x+(u-x)*at/length, y+(v-y)*at/length
            if not support(px, py):
                return False
            at += interval(px, py)
        return True

    @signature
    def sweep(x, y, u, v):
        try:
            return int(free(x, y, u, v))
        except Exception as exc:
            if not errors:
                errors.append(str(exc))
            return 0

    sweep.invalidate = free.cache_clear
    contract.SceneSurvey.argtypes = (signature, ctypes.POINTER(scalar))
    contract.SceneSurvey.restype = None
    contract.SceneSurvey(sweep, state)
    arm = ctypes.CFUNCTYPE(ctypes.c_int, scalar, scalar, scalar, scalar, scalar)

    @arm
    def hand(x, y, u, v, z):
        try:
            hit = ue.SystemLibrary.sphere_trace_single(world, ue.Vector(x,y,z), ue.Vector(u,v,z),
                1.5, trace, True, [], debug, False)
            if hit:
                ue.log_warning(f"Contact obstruction from {(x,y)} to {(u,v)} at {z}")
            return int(not hit)
        except Exception as exc:
            if not errors:
                errors.append(str(exc))
            return 0

    sweep.hand = hand  # keep both callbacks alive throughout the session
    contract.SceneHand.argtypes = (arm,)
    contract.SceneHand.restype = None
    contract.SceneHand(hand)
    dx, dy, east, x, y, z, radius, step, stand_x, stand_y = state[:10]
    draw = dict(delta=state[10:12], pan=state[12:14])
    half = 82
    height = half + step
    for name, delta in (("dining_near", ue.Vector(dx, dy, 0)), ("dining_east", ue.Vector(east, 0, 0))):
        chair = tagged[name]
        chair.static_mesh_component.set_mobility(ue.ComponentMobility.MOVABLE)
        chair.add_actor_local_offset(delta, False, True)

    ignore = [a for a in actors if a != tagged["Farmhouse_kitchen"]]
    for i in (-9, 0, 9):
        for j in (-9, 0, 9):
            if not ue.SystemLibrary.line_trace_single(world, ue.Vector(x+i, y+j, z+.5),
                    ue.Vector(x+i, y+j, z-.5), trace, True, ignore, debug, False):
                raise RuntimeError("Kitchen cup support missing")
    if not free(stand_x, stand_y, stand_x+.1, stand_y):
        raise RuntimeError("Kitchen approach blocked")
    clear = contract.SceneClear
    clear.argtypes = (scalar, scalar, scalar, scalar, ctypes.c_int)
    for a, b in (((809, 785), (809, 1090)), ((1076, 1281), (1118, 1371))):
        if clear(*a, *b, 0):
            raise RuntimeError(f"Passed through closed door or office wall {a} to {b}")
    for a, b in (((1076, 1281), (1118, 1371)), ((650.805, 691.884), (650, 783))):
        if not clear(*a, *b, 1) or not clear(*b, *a, 1):
            raise RuntimeError(f"Missing two-way passage {a} to {b}: {errors}")
    supports = {}
    for t in range(-60, 61, 3):
        at = ue.Vector(1097+.419*t, 1326+.908*t, 0)
        dz = ue.Vector(0, 0, 24)
        supports[t] = [key for key in ("Oak_floor", "Entry_porch") if ue.SystemLibrary.line_trace_single(
            world, at+dz, at-dz, trace, True, masks[key], debug, False)]
        if not support(at.x, at.y):
            raise RuntimeError(f"Missing threshold at {t} cm")
    return sweep, errors, dict(chair=draw, door=supports, kitchen=[x, y, z], counterStand=[stand_x, stand_y],
                               radius=radius, height=height)


def privacy(world, actors, tagged, observers, toilet):
    """Measure structural sightlines only. Neither a window nor a collision hit proves visual privacy."""
    targets = {"wc": toilet}
    for name in ("Main_bedroom", "Second_bedroom"):
        center, _ = tagged[name].get_actor_bounds(False)
        targets[name] = [center.x, center.y]
    # Keep the same query as player movement. Identify possible screens separately
    # so a high chair, a tap or an unrelated mesh cannot certify a room divider.
    screens = ("Lodge", "Pantry_wall", "Washroom", "Bedroom_side", "Scullery", "Landing",
               "Main_bedroom", "Second_bedroom", "Office")
    masks = {name: [a for a in actors if a != tagged[name]] for name in screens if name in tagged}
    views = []
    for source, origin in observers.items():
        for target, destination in targets.items():
            for eye, height in ((115, 115), (160, 115), (160, 160)):
                def blocked(ignore):
                    return bool(ue.SystemLibrary.line_trace_single(
                        world, ue.Vector(*origin, eye), ue.Vector(*destination, height),
                        ue.TraceTypeQuery.TRACE_TYPE_QUERY1, True, ignore, ue.DrawDebugTrace.NONE, False))
                hit = blocked([])
                layers = [key for key, ignore in masks.items() if blocked(ignore)] if hit else []
                views.append(dict(source=source, target=target, heights=[eye, height], hit=hit, layers=layers))
    return dict(observers=observers, targets=targets, views=views, clear=sum(not v["hit"] for v in views))


def dividers(contract, world, before):
    # These queries include the source map and C++ wall sections. They do
    # not depend on whether the camera temporarily cuts a wall away.
    wall = contract.SceneWall
    wall.argtypes = (ctypes.c_float,)*4 + (ctypes.c_int,)
    def measure(origin, dest, heights, mask):
        start, end = heights
        hit = bool(ue.SystemLibrary.line_trace_single(
            world, ue.Vector(*origin, start), ue.Vector(*dest, end),
            ue.TraceTypeQuery.TRACE_TYPE_QUERY1, True, [], ue.DrawDebugTrace.NONE, False))
        divider = wall(*origin, *dest, mask)
        return dict(existing=hit, divider=divider, clear=not hit and divider < 0)
    rows = []
    for row in before["views"]:
        a = before["observers"][row["source"]]
        b = before["targets"][row["target"]]
        rows.append(dict(source=row["source"], target=row["target"], heights=row["heights"],
                         originalClear=not row["hit"], closed=measure(a, b, row["heights"], 0),
                         opened=measure(a, b, row["heights"], 7)))
    control = {}
    for key in ("meal", "counter"):
        control[key] = measure(before["observers"]["aisle"], before["observers"][key], [160, 160], 0)
    for i in range(3):
        pos = (ctypes.c_float*5)()
        contract.ScenePanel(i, 0, pos)
        control[str(i)] = measure(pos[:2], pos[2:4], [160, 160], 1 << i)
        if measure(pos[:2], pos[2:4], [160, 160], 0)["clear"]:
            raise RuntimeError(f"Missing closed door {i}")
    return dict(views=rows, controls=control, clear=sum(r["closed"]["clear"] for r in rows))


def walk_rooms(contract, drive, state):
    result = []
    for i in range(3):
        drive(1)
        pos = (ctypes.c_float*5)()
        def op(command):
            return bool(contract.ScenePanel(i, command, pos))
        def until(goal, label):
            for _ in range(160):
                drive()
                op(0)
                if goal():
                    return
            raise RuntimeError(f"Room {i} {label} stalled at {state[:2]} {pos[:]}")
        if op(2):
            raise RuntimeError(f"Room {i} reachable with closed door: {pos[:]}")
        if not op(1):
            x,y = pos[2:4]
            free = contract.SceneClear
            spots = [(dx,dy) for dx in range(-45,46,15) for dy in range(-45,46,15)
                     if free(x+dx,y+dy,x+dx,y+dy,0)]
            corridor = [(533,715),(550,762),(564,813),(631,823),(632,949),(735,1120)]
            path = [(x,y)] + corridor
            edges = [free(*a,*b,0) for a,b in zip(path, path[1:])]
            raise RuntimeError(f"Room {i} blocked approach: {pos[:]} aisle={edges}, offsets={spots}")
        until(lambda: pos[4] == 1, "open")
        if not op(2):
            raise RuntimeError(f"Room {i} cannot enter {pos[:]}")
        until(lambda: math.dist(state[:2], pos[:2]) < .02, "enter")
        if not op(1):
            raise RuntimeError(f"Room {i} cannot close inside")
        until(lambda: pos[4] == 0, "shut")
        if i != 2:
            if not op(4):
                raise RuntimeError(f"Room {i} blocked walk to bed {pos[:2]}")
            bedside = pos[:2]
            until(lambda: math.dist(state[:2], bedside) < .02, "bedside")
            if not op(2):
                raise RuntimeError(f"Room {i} cannot walk back from bed")
            until(lambda: math.dist(state[:2], pos[:2]) < .02, "return to handle")
        if i == 2:
            drive(12)
            until(lambda: bool(state[36]), "closed-room WC")
            until(lambda: not state[39] and bool(state[46]), "stay inside")
            drive(17)
            until(lambda: bool(state[36]) and bool(state[48]), "closed-room basin")
            drive(6)
            drive(8)
            if state[36] or not state[46]:
                raise RuntimeError("On-site interruption consumed the rinse")
            drive(7)
            until(lambda: not state[39] and not state[46], "finish on-site rinse")
            if state[0] < pos[2] or pos[4] != 0:
                raise RuntimeError("On-site use opened the door or ejected the player")
        drive(6)
        drive(7)
        if op(3) or not op(1):
            raise RuntimeError(f"Room {i} closed passage or resume invalid")
        until(lambda: pos[4] == 1, "reopen")
        if not op(3):
            raise RuntimeError(f"Room {i} cannot leave")
        until(lambda: math.dist(state[:2], pos[2:4]) < .02, "leave")
        result.append(dict(inside=pos[:2], outside=pos[2:4], cm=state[9]))
    return result


def round_trip(drive, state):
    """Use C++ player intents, never set the position or the room."""
    def until(done):
        for _ in range(180):
            drive()
            if done():
                return
        raise RuntimeError(f"Route stalled {state[:26]}")
    drive(1)
    drive(2)
    until(lambda: state[21] == 1)
    drive(13)
    until(lambda: state[21] == 3)
    drive(6)
    drive(2)
    until(lambda: state[21] == 1)
    drive(7)
    if state[21] != 3:
        raise RuntimeError("Kitchen support changed on restore")
    drive(2)
    until(lambda: state[21] == 1)
    drive(3)
    until(lambda: state[21] == 0)
    drive(14)
    until(lambda: state[22] == 1)
    drive(15)
    until(lambda: state[23] and not state[25])
    drive(14)
    until(lambda: state[22] == 0)
    drive(14)
    until(lambda: state[22] == 1)
    drive(16)
    until(lambda: not state[23] and not state[25])
