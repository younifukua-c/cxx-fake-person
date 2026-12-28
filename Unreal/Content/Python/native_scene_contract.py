"""Check two in-memory rigs using the actual Win64 C++ rules. No input emulation."""
import ctypes
import math
import unreal as ue


def check(output, tagged):
    step = ctypes.CDLL(str(output / "Contract.dll")).SceneStep
    step.argtypes = (ctypes.c_int, ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_float))
    step.restype = ctypes.c_int
    state = (ctypes.c_float*26)()
    slot = (ctypes.c_float*22)()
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
    return dict(returned=True, steps=n+1, playerCm=state[9], fatherCm=state[19], closestCm=closest,
                player=player.get_name(), father=dad.get_name(), saveBytes=save.stat().st_size)
