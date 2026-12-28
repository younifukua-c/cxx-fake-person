"""Check two in-memory rigs using the actual Win64 C++ rules. No input emulation."""
import ctypes
import math
import unreal as ue
import native_passage_check as passage


def approach(contract, tagged, world, masks, state):
    bind = contract.SceneToilet
    bind.argtypes = (ctypes.c_float, ctypes.c_float, ctypes.POINTER(ctypes.c_float))
    bind.restype = ctypes.c_int
    center, extent = tagged["Water_closet"].get_actor_bounds(False)
    intervals = bind(center.x, center.y + extent.y, state)
    x, y, tx, ty, radius, half, z = state[:7]
    trace = ue.TraceTypeQuery.TRACE_TYPE_QUERY1
    if ue.SystemLibrary.capsule_trace_single(world, ue.Vector(x, y, z), ue.Vector(tx, ty, z),
            radius, half, trace, True, [], ue.DrawDebugTrace.NONE, False):
        raise RuntimeError("Blocked aisle to WC")
    support = []
    for i in range(intervals+1):
        px, py = x + (tx-x)*i/intervals, y + (ty-y)*i/intervals
        hit = [name for name in ("Oak_floor", "Tiled_floor") if ue.SystemLibrary.line_trace_single(
               world, ue.Vector(px, py, 24), ue.Vector(px, py, -24), trace, True,
               masks[name], ue.DrawDebugTrace.NONE, False)]
        if not hit:
            raise RuntimeError(f"Missing interior support {px}, {py}")
        support.append(hit)
    center, extent = tagged["Washstand"].get_actor_bounds(False)
    sink = contract.SceneBasin
    sink.argtypes = bind.argtypes
    sink.restype = None
    sink(center.x, center.y + extent.y, state)
    bx, by = state[:2]
    for sx, sy in ((x, y), (tx, ty)):
        if ue.SystemLibrary.capsule_trace_single(world, ue.Vector(sx, sy, z), ue.Vector(bx, by, z),
                radius, half, trace, True, [], ue.DrawDebugTrace.NONE, False):
            raise RuntimeError("Basin approach obstructed")
        for i in range(intervals+1):
            u, v = sx + (bx-sx)*i/intervals, sy + (by-sy)*i/intervals
            if not any(ue.SystemLibrary.line_trace_single(world, ue.Vector(u,v,24), ue.Vector(u,v,-24),
                   trace, True, masks[name], ue.DrawDebugTrace.NONE, False) for name in ("Oak_floor", "Tiled_floor")):
                raise RuntimeError("Basin support missing")
    return dict(aisle=[x, y], stand=[tx, ty], basin=[bx, by], capsule=[radius, half, z], floorHits=support)


def check(output, tagged, world, actors):
    contract = ctypes.CDLL(str(output / "Contract.dll"))
    step = contract.SceneStep
    step.argtypes = (ctypes.c_int, ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_float))
    step.restype = ctypes.c_int
    state = (ctypes.c_float*61)()
    slot = (ctypes.c_float*contract.SceneFields())()
    surfaces = ("Oak_floor", "Entry_porch", "Estate_soil", "Courtyard_setts", "Tiled_floor", "Landing")
    masks = {key: [a for a in actors if a != tagged[key]] for key in surfaces}
    anchors = {}
    observers = {}
    for i, key in enumerate(("hall", "cup", "meal", "sofa", "inside", "outside", "well", "gate")):
        if not contract.SceneAnchor(i, state):
            raise RuntimeError("Missing native anchor " + key)
        point = ue.Vector(*state[:3])
        if key in ("cup", "meal"):
            observers[key] = state[:2]
        if key == "sofa":
            sofa = state[:2]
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

    sweep, errors, survey = passage.bind(contract, state, tagged, world, actors, masks)
    import json
    (output / "support.json").write_text(json.dumps(survey))
    bath = approach(contract, tagged, world, masks, state)
    observers["aisle"] = bath["aisle"]
    observers["counter"] = survey["counterStand"]
    # Freeze the original observers and targets before swapping room meshes.
    observers["meal"] = [694, 757]
    survey["privacy"] = passage.privacy(world, actors, tagged, observers, bath["stand"])
    from native_furniture_check import install, previous_slots
    old = [(694,757), (254,645), (1030,495), (805,462), (172,1508)]
    before = [contract.SceneClear(x,y,x,y,0) for x,y in old]
    survey["supports"] = install(world, actors, tagged, survey["chair"])
    from native_telemetry import bind_fittings
    survey["installed"] = bind_fittings(contract, tagged)
    # The full divider and doorway take the place of the old solid low rail.
    tagged["Landing"].static_mesh_component.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
    from native_furniture_check import dresser, walk_dishes, reach_stacks, walk_plan
    survey["dresser"] = dresser(contract, world, actors, tagged, sweep)
    from native_cleaning_check import install_rack, walk_tools, clean_after_entry
    survey["rack"] = install_rack(contract, tagged, sweep)
    sweep.invalidate()
    survey["migrated"] = previous_slots(contract, world, actors, tagged, old, before, sweep, survey)
    survey["dividers"] = passage.dividers(contract, world, survey["privacy"])
    (output / "support.json").write_text(json.dumps(survey))
    if not contract.SceneOldSlot():
        raise RuntimeError("Failed to load prior Dusk recording from the west aisle")
    survey["oldSlotVersion"]=3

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
        dad.set_actor_hidden_in_game(not state[38])

    survey["bowls"] = walk_dishes(drive, state)
    survey["stacks"] = reach_stacks(drive, state)
    from native_furniture_check import check_aisle
    survey["bay"] = check_aisle(contract, world, tagged, actors, survey)
    (output / "aisle.json").write_text(json.dumps(survey["bay"]))
    survey["plan"] = walk_plan(drive, state)
    from native_furniture_check import walk_setting
    survey["setting"] = walk_setting(drive, state)
    survey["tools"] = walk_tools(drive,state)
    survey["walks"] = passage.walk_rooms(contract, drive, state)
    (output / "support.json").write_text(json.dumps(survey))
    passage.round_trip(drive, state)
    survey["playerCleaning"] = clean_after_entry(drive, state)
    (output / "support.json").write_text(json.dumps(survey))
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
    nearest = None
    journey = []
    first_exit = None
    for n in range(1800):
        drive()
        if n % 10 == 0:
            journey.append([n//10, *[round(state[i], 2) for i in (0, 1, 10, 11, 22, 25)]])
        distance = math.dist(state[:2], state[10:12])
        if distance < closest:
            closest = distance
            nearest = [n, *state[:2], *state[10:12]]
        outside |= bool(state[23] and state[24])
        if state[24] and first_exit is None:
            first_exit = n/10
        if outside and not state[23] and not state[24]:
            returned = True
    (output / "journey.json").write_text(json.dumps(journey))
    survey["nearest"] = nearest
    survey["exitSeconds"] = first_exit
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
    drive(12)
    for _ in range(110):
        drive()
        if state[36] > 1:
            break
    if not state[37] or state[36] <= 1 or math.dist(state[:2], bath["stand"]) > .02 or state[35] < 18:
        raise RuntimeError("Player did not reach fixture")
    drive(6)
    drive(8)
    if state[36] or state[35] < 18:
        raise RuntimeError("Interruption counted as completed")
    drive(7)
    for _ in range(6):
        drive(9)
    if state[35] >= 1 or math.dist(state[:2], bath["stand"]) < 1:
        raise RuntimeError("Failed to finish and leave")
    for _ in range(40):
        drive()
        if not state[39]:
            break
    if not state[46]:
        raise RuntimeError("Player automatically washed")
    drive(17)
    for _ in range(80):
        drive()
        if state[36]:
            break
    if not state[36] or not state[46] or not state[48] or math.dist(state[:2],bath["basin"]) > .02:
        raise RuntimeError("Player not at basin")
    drive(6)
    drive(8)
    if not state[46] or state[36]:
        raise RuntimeError("Interrupted hand wash completed")
    drive(7)
    drive(9)
    if state[46]:
        raise RuntimeError("Hand washing did not resume")
    bath.update(playerResume=True, washResume=True, residentUses=[], washes=0)
    drive(1)
    meals = []
    drinks = []
    work = 0
    nap = sleep = False
    cleaning=[]
    for _ in range(1200):
        remaining, water = state[29:31]
        before, bowel = state[34], state[42]
        food_load, liquid_load, duration = state[43:46]
        at = state[10:12]
        soiled = state[47]
        drive(9)
        if not cleaning or state[56:59]!=cleaning[-1][1:]:
            cleaning.append([state[27],*state[56:59]])
        if soiled and not state[47]:
            bath["washes"] += 1
        fixture = bath["basin" if state[48] else "stand"]
        if state[36] and (state[38] or state[37] or math.dist(state[10:12], fixture) > .02):
            raise RuntimeError("Resident did not have exclusive access at fixture")
        if state[34] < before:
            if math.dist(at, bath["stand"]) > .02 or not state[39]:
                raise RuntimeError("Bladder changed before arrival")
            if (duration == 14) != (state[42] < bowel):
                raise RuntimeError("Wrong duration or premature relief")
            bath["residentUses"].append([int(state[26]), round(state[27], 2), int(duration)])
        if math.dist(state[10:12], sofa) < .1:
            sleep |= bool(state[40])
            nap |= bool(state[41])
        if state[29] != remaining:
            if state[43] <= food_load or state[29] != remaining-1:
                raise RuntimeError("Meal failed to enter digestion")
            meals.append([int(state[26]), round(state[27], 2), int(state[28]), int(state[29])])
        if state[30] != water:
            if state[44] <= liquid_load or state[30] != water-1:
                raise RuntimeError("Drink failed to enter digestion")
            drinks.append([int(state[26]), round(state[27], 2), int(state[30])])
        work = max(work, state[31])
    if (not nap or not sleep or not bath["residentUses"] or state[26] != 2 or
            abs(state[27]-540) > .01 or work <= 0 or state[30] >= 12 or
            [m[2:] for m in meals] != [[2, 8], [6, 7], [1, 6]]):
        raise RuntimeError(f"Household day diverged {meals}, {state[26:]}")
    report["household"] = dict(steps=1200, meals=meals, workMinutes=work, drinks=drinks, drinksLeft=state[30],
                               nextMinute=state[27], careResume=True, nap=nap, sleep=sleep, washroom=bath)
    if bath["washes"] != len(bath["residentUses"]):
        raise RuntimeError("Resident hand wash missing")
    if errors:
        raise RuntimeError(errors)
    if first_exit is None or first_exit >= 45:
        raise RuntimeError(f"First trip stuck at door, exit={first_exit}, nearest={nearest}")
    if not returned or closest <= 34:
        raise RuntimeError(f"return={returned}, closest={closest} at {nearest}")
    survey["cleaning"]=cleaning
    changes = [row[1:] for row in cleaning]
    if ([4, 0, 1] not in changes or [0, 4, 0] not in changes or
            [0, 0, 0] not in changes[1:] or any(changes[-1][:2])):
        raise RuntimeError(f"Resident chores incomplete {cleaning}")
    report["survey"] = survey
    return report
