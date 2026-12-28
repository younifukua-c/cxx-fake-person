"""Dusk utility rack. Collision in the game world, no commandlet actor edits."""
import ctypes
import math
import unreal as ue


def install_rack(contract,tagged,sweep):
    data = (ctypes.c_float*12)()
    contract.SceneCleaning.restype=None
    contract.SceneCleaning(data)
    x,y,u,v=data[:4]
    for key,count in (("Stand",520),("Broom",2960),("Mop",3880)):
        name="Cleaning_"+key
        part=ue.load_object(None, "/Game/Pineveil/Daily/Furniture/"+name+"."+name)
        if not part or part.get_num_triangles(0)!=count:
            raise RuntimeError("Missing "+key)
        if key=="Stand":
            box=part.get_bounding_box()
            bounds=[box.min.x, box.min.y, box.max.x, box.max.y, box.max.z]
            # The game commandlet does not expose add_component_by_class.
            # Borrow one component completely outside this test's bounds.
            # Never move a tested blocker or save the transient world.
            for label in ("River_pail","River_tool_rest","Orchard_wheelbarrow","Plot_11","Plot_0"):
                owner=tagged[label]
                center,extent=owner.get_actor_bounds(False)
                if center.x-extent.x>2000 or center.y-extent.y>1900 or center.x+extent.x<0 or center.y+extent.y<0:
                    rack=owner.get_component_by_class(ue.StaticMeshComponent)
                    if rack:
                        break
            else:
                raise RuntimeError("No distant component for temporary rack")
            rack.set_mobility(ue.ComponentMobility.MOVABLE)
            rack.set_static_mesh(part)
            owner.set_actor_scale3d(ue.Vector(1,1,1))
            owner.set_actor_location_and_rotation(ue.Vector(x,y,0),
                ue.Rotator(yaw=math.degrees(math.atan2(v,u))),False,True)
            rack.set_collision_profile_name("BlockAllDynamic")
            rack.set_collision_enabled(ue.CollisionEnabled.QUERY_ONLY)
    sweep.invalidate()
    if contract.SceneClear(x,y,x,y,0):
        raise RuntimeError("Rack has no collision")
    for i in range(4,12,2):
        if not contract.SceneClear(*data[i:i+2],*data[i:i+2],0):
            raise RuntimeError(f"Blocked tool stand {data[i:i+2]}")
    return dict(sites=data[:],bounds=bounds,borrowed=label,original=[center.x,center.y,extent.x,extent.y])


def walk_tools(drive,state):
    drive(1)
    log=[]
    for i in range(2):
        for op,place in ((44+i,1),(43,3),(44+i,1),(38,0)):
            drive(op)
            for tick in range(200):
                drive()
                if state[56+i]==place:
                    break
            if state[56+i]!=place or state[50]!=(34+i if place==1 else -1):
                raise RuntimeError(f"Tool op {op} to {place} at {state[:2]}: {state[49:]}")
            before=state[:2]+state[49:58]
            drive(6)
            drive(7)
            if before!=state[:2]+state[49:58]:
                raise RuntimeError("Tool moved during restore")
            log.append([op,place,tick+1,*state[:2]])
    return log


def clean_after_entry(drive, state):
    """Continue the porch walk. The only dirt source is crossing the sill."""
    log = []

    def walk(op, reached):
        drive(op)
        for tick in range(200):
            drive()
            if reached():
                log.append([op, tick+1, *state[:2], *state[56:59]])
                return
        raise RuntimeError(f"Cleaning {op} stalled at {state[:2]}, {state[56:]}")

    if state[58] != 2:
        raise RuntimeError("No footprints after re-entry")
    walk(44, lambda: state[56] == 1)
    walk(46, lambda: state[60] > .4)
    drive(8)
    if state[60] or state[58] != 2:
        raise RuntimeError("Interrupted sweeping cleared the entry")
    walk(46, lambda: state[58] == 1)
    walk(38, lambda: state[56] == 0)
    walk(45, lambda: state[57] == 1)
    walk(46, lambda: state[58] == 0)
    walk(38, lambda: state[57] == 0)
    drive(6)
    drive(7)
    if any(state[56:61]):
        raise RuntimeError("Clean entry or returned tools changed on restore")
    return log
