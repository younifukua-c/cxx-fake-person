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
        at = radius
        while at < length:
            if not support(x+(u-x)*at/length, y+(v-y)*at/length):
                return False
            at += radius
        return True

    @signature
    def sweep(x, y, u, v):
        try:
            return int(free(x, y, u, v))
        except Exception as exc:
            if not errors:
                errors.append(str(exc))
            return 0

    contract.SceneSurvey.argtypes = (signature, ctypes.POINTER(scalar))
    contract.SceneSurvey.restype = None
    contract.SceneSurvey(sweep, state)
    dx, dy, east, x, y, z, radius, step, stand_x, stand_y = state[:10]
    half = 82
    height = half + step
    for name, delta in (("dining_near", ue.Vector(dx, dy, 0)), ("dining_east", ue.Vector(east, 0, 0))):
        chair = tagged[name]
        chair.static_mesh_component.set_mobility(ue.ComponentMobility.MOVABLE)
        chair.add_actor_world_offset(delta, False, True)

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
    return sweep, errors, dict(door=supports, kitchen=[x, y, z], counterStand=[stand_x, stand_y],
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
