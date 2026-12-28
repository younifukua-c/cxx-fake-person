"""Check two in-memory rigs using the actual Win64 C++ rules. No input emulation."""
import ctypes
import math
import unreal as ue


def check(output, tagged, world, actors):
    contract = ctypes.CDLL(str(output / "Contract.dll"))
    step = contract.SceneStep
    step.argtypes = (ctypes.c_int, ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_float))
    step.restype = ctypes.c_int
    state = (ctypes.c_float*34)()
    slot = (ctypes.c_float*contract.SceneFields())()
    surfaces = ("Oak_floor", "Entry_porch", "Estate_soil", "Courtyard_setts", "Tiled_floor", "Landing")
    masks = {key: [a for a in actors if a != tagged[key]] for key in surfaces}
    anchors = {}
    for i, key in enumerate(("hall", "cup", "meal", "sofa", "inside", "outside", "well", "gate")):
        if not contract.SceneAnchor(i, state):
            raise RuntimeError("Missing native anchor " + key)
        point = ue.Vector(*state[:3])
        delta = ue.Vector(0, 0, 24)
        anchors[key] = [name for name in surfaces if ue.SystemLibrary.line_trace_single(
            world, point + delta, point - delta, ue.TraceTypeQuery.TRACE_TYPE_QUERY1,
            True, masks[name], ue.DrawDebugTrace.NONE, False)]
        allowed = surfaces[:1] + ("Tiled_floor",) if i < 5 else ("Entry_porch", "Estate_soil", "Courtyard_setts", "Landing")
        if not set(anchors[key]).intersection(allowed):
            raise RuntimeError("Missing support under " + key)
    # NullRHI probe only. Dusk's second rig is normally reserved for cup sections.
    # This validates body motion, not the third mesh in the packaged renderer.
    player, dad = tagged["Table_Cup"], tagged["Father_Table"]
    for actor in (dad, player):
        mesh = actor.skeletal_mesh_component
        mesh.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
        mesh.stop()
        for i in range(mesh.get_num_materials()):
            mesh.show_material_section(i, i, not 8 <= i < 12, 0)
        actor.set_actor_hidden_in_game(False)

    def drive(op=0):
        if not step(op, state, slot):
            raise RuntimeError(f"Rule rejected {op}, {state[:]}")
        for j, actor in [(0, player), (10, dad)]:
            x, y, z, fx, fy, seconds, dx, dy, angle = state[j:j+9]
            yaw = math.atan2(fy, fx)-math.radians(angle)
            a, b = math.cos(yaw), math.sin(yaw)
            pos = ue.Vector(x-dx*a+dy*b, y-dx*b-dy*a, z)
            actor.set_actor_location_and_rotation(pos, ue.Rotator(yaw=math.degrees(yaw)), False, True)
            actor.skeletal_mesh_component.set_position(seconds, False)
            got = actor.get_actor_location()
            if math.dist((got.x, got.y, got.z), (pos.x, pos.y, pos.z)) > .1:
                raise RuntimeError("Actor not movable")
        tagged["FarmhouseFront"].set_actor_hidden_in_game(not state[23])
        tagged["Cutaway_sill"].set_actor_hidden_in_game(bool(state[23]))

    drive(1)
    drive(2)
    for _ in range(130):
        drive()
        if state[21] == 1:
            break
    if state[21] != 1:
        raise RuntimeError("Pickup did not finish")
    drive(6)
    save = output / "contract.bin"
    save.write_bytes(bytes(slot))
    drive(3)
    drive()
    if state[21] != 0:
        raise RuntimeError("Table release did not finish")
    slot = type(slot).from_buffer_copy(save.read_bytes())
    drive(7)
    if state[21] != 1:
        raise RuntimeError("Held object did not survive")
    drive(4)
    y = state[1]
    drive(8)
    if not state[20] or state[1] <= y:
        raise RuntimeError("Cannot walk under observation")
    drive(5)
    outside = returned = False
    closest = float("inf")
    for n in range(1800):
        drive()
        closest = min(closest, math.dist(state[:2], state[10:12]))
        outside |= bool(state[23] and state[24])
        if outside and not state[23] and not state[24]:
            returned = True
    if not returned or closest <= 34:
        raise RuntimeError(f"return={returned}, closest={closest}")
    report = dict(returned=True, steps=n+1, anchors=anchors, playerCm=state[9], fatherCm=state[19],
                  closestCm=closest, player=player.get_name(), father=dad.get_name(), saveBytes=save.stat().st_size)
    drive(1)
    drive(10)
    drive(11)
    drive(9)
    if not state[32]:
        raise RuntimeError("Care did not start")
    drive(6)
    drive(8)
    if state[32]:
        raise RuntimeError("Manual movement did not interrupt care")
    drive(7)
    for _ in range(3):
        drive(9)
    if state[32] or state[33] > 3:
        raise RuntimeError("Care failed to resume")
    drive(1)
    meals = []
    work = 0
    for _ in range(1200):
        remaining = state[29]
        drive(9)
        if state[29] != remaining:
            meals.append([int(state[26]), round(state[27], 2), int(state[28]), int(state[29])])
        work = max(work, state[31])
    if (state[26] != 2 or abs(state[27]-540) > .01 or work <= 0 or state[30] >= 12 or
            [m[2:] for m in meals] != [[2, 8], [6, 7], [1, 6]]):
        raise RuntimeError(f"Household day diverged {meals}, {state[26:]}")
    report["household"] = dict(steps=1200, meals=meals, workMinutes=work, drinksLeft=state[30],
                               nextMinute=state[27], careResume=True)
    return report
