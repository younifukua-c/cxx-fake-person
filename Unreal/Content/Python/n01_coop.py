"""One authored UE Actor. No stock, replacement mesh or chore logic in the map builder."""
from n01_assembly import ue, plan, fit, spawn, vec
from n01_yard import SITE, placement, site, survey, surfaces, trial_reach, aisle

CONTROLS = ("Hopper","Tap","Gate","Egg")


def mm(v):
    return v.x*10,v.y*10,v.z*10


def socket(part, name):
    if not part.does_socket_exist(name):
        raise ValueError(part.get_name()+" lacks "+name)
    return part.get_socket_location(name)


def inspect(actor):
    groups = {k:[] for k in (*CONTROLS,"StoredEgg","Hen","ReserveHen","Frame","Nest","Tray","Divider",
                             "Channel","Cistern","Trough","Pipe","ReserveBowl")}
    for part in actor.get_components_by_class(ue.MeshComponent):
        tags = [str(t)[4:] for t in part.get_editor_property("component_tags") if str(t).startswith("Pen.")]
        if not tags:
            continue
        if len(tags)!=1 or tags[0] not in groups or not part.get_material(0):
            raise ValueError(("Unknown or unfinished poultry part",part.get_name(),tags))
        key = tags[0]
        if key in ("Hen","ReserveHen"):
            bird = part.get_skeletal_mesh_asset()
            if not bird or bird.get_path_name().split(".")[0]!=SITE["hen"]:
                raise ValueError("Unexpected bird source")
            socket(part,"Bill")
        elif not isinstance(part,ue.StaticMeshComponent) or not part.static_mesh:
            raise ValueError(key+" requires a physical mesh")
        if not part.get_editor_property("visible"):
            raise ValueError(key+" is disabled")
        if key in CONTROLS:
            socket(part,"Use")
            socket(part,"Stand")
            if (part.get_collision_response_to_channel(ue.CollisionChannel.ECC_VISIBILITY)!=ue.CollisionResponse.ECR_BLOCK
                    or part.get_collision_enabled() not in (ue.CollisionEnabled.QUERY_ONLY,ue.CollisionEnabled.QUERY_AND_PHYSICS)):
                raise ValueError(key+" has no query surface")
        if bool(part.get_editor_property("hidden_in_game")) != (key in ("StoredEgg","ReserveHen")):
            raise ValueError(key+" unexpected initial visibility")
        groups[key].append(part)
    for key,parts in groups.items():
        if not parts or (key!="StoredEgg" and len(parts)!=1):
            raise ValueError(("Missing or duplicate",key,len(parts)))
    egg = groups["Egg"][0]
    positions = [egg.get_world_location()]
    for slot in groups["StoredEgg"]:
        if slot.static_mesh!=egg.static_mesh or any((slot.get_world_location()-p).length()<.1 for p in positions):
            raise ValueError("Duplicated or mismatched egg slot")
        positions.append(slot.get_world_location())
    return groups


def install():
    path = SITE["prefab"]
    if not path:
        return dict(station=None,reason="No approved single-pen assembly")
    if not path.startswith("/Game/Pineveil/"):
        raise ValueError("Only registered project assets")
    kind = ue.EditorAssetLibrary.load_blueprint_class(path)
    if not kind:
        raise LookupError(path)
    # Spawn in the reserved patch, not inside the building. Align the
    # authored ground socket instead of using animated bird/feather bounds.
    (left,top,_,_),ground,_ = site(plan)
    actor = spawn(kind,SITE["station"],"Coop",(left,top,ground))
    parts = inspect(actor)
    base = socket(parts["Frame"][0],"Ground")
    centre,extent = actor.get_actor_bounds(False)
    lo,hi = mm(centre-extent),mm(centre+extent)
    move = placement(plan,(*lo[:2],base.z*10),hi)
    dest = actor.get_actor_location()+vec(move)
    actor.set_actor_location(dest,False,True)
    if (actor.get_actor_location()-dest).length()>.05:
        raise RuntimeError("Station did not settle at the approved pivot")
    return describe(actor)


def describe(actor):
    if not SITE["prefab"] or actor.get_class().get_path_name().split(".")[0]!=SITE["prefab"]:
        raise ValueError("Mismatched station package")
    parts = inspect(actor)
    centre,extent = actor.get_actor_bounds(False)
    lo,hi = mm(centre-extent),mm(centre+extent)
    (l,t,r,b),soil,_ = site(plan)
    ground = socket(parts["Frame"][0],"Ground")
    if (not (l-1<=lo[0]<hi[0]<=r+1 and t-1<=lo[1]<hi[1]<=b+1)
            or abs(ground.z*10-soil)>1):
        raise ValueError("Coop outside signed footprint")
    mounts = {}
    for key in CONTROLS:
        part = parts[key][0]
        feet = mm(socket(part,"Stand"))
        if abs(feet[2]-soil)>1:
            raise ValueError(key+" standing position off soil")
        touch = mm(socket(part,"Use"))
        mounts[key] = dict(stand=feet,touch=touch,component=part.get_name(),**trial_reach(feet,touch))
    gate = parts["Gate"][0]
    touch = mm(socket(gate,"UseReserve"))
    feet = mm(socket(gate,"StandReserve"))
    if abs(feet[2]-soil)>1 or (vec(touch)-vec(mounts["Gate"]["touch"])).length()<=.1:
        raise ValueError("Reserve side of gate is not independently accessible")
    mounts["GateReserve"] = dict(stand=feet,touch=touch,component=gate.get_name(),**trial_reach(feet,touch))
    for slot in parts["StoredEgg"]:
        centre = ue.SystemLibrary.get_component_bounds(slot)[0]
        trial_reach(mounts["Egg"]["stand"],mm(centre))
    return dict(station=SITE["station"],source=SITE["prefab"],bounds=[lo,hi],controls=mounts,
                slots=sorted(p.get_name() for p in parts["StoredEgg"]))


def check_yard(by_id, pawn, ray, unpack):
    """Uncooked query scene. No walking AI, save changes or item awards here."""
    owners = [actor for actor in by_id.values() if actor.actor_has_tag("Role.Coop")]
    if len(owners)!=int(bool(SITE["prefab"])) or (owners and owners[0]!=by_id.get(SITE["station"])):
        raise ValueError("Map and approved inventory owner disagree")
    result = describe(owners[0]) if owners else dict(station=None,controls={})
    legs = 0
    capsule = pawn.get_component_by_class(ue.CapsuleComponent)
    capsule.set_editor_property("trace_complex_on_move",True)
    radius = capsule.get_scaled_capsule_radius()*10
    half = capsule.get_scaled_capsule_half_height()*10
    max_step = pawn.get_component_by_class(ue.CharacterMovementComponent).get_editor_property("max_step_height")*10
    l,t,r,b,soil = surfaces(plan)["garden"]

    def supported(sample):
        key,x,y,z = sample
        hit = ray((x,y,z+18),(x,y,z-18))
        if not hit or unpack("BreakHitResult",(hit,))[9]!=by_id[key]:
            raise ValueError(("Wrong floor at",sample))
        if key=="garden" and not (l+radius<=x<=r-radius and t+radius<=y<=b-radius):
            raise ValueError(("Outside garden",sample))

    def sweep(route):
        nonlocal legs
        for key,x,y,z in route:
            supported((key,x,y,z))
        for a,c in zip(route,route[1:]):
            _,x,y,h = a
            _,u,v,k = c
            top = max(h,k)
            # Isolate overhead and side clearance at each riser. This
            # never substitutes for a CharacterMovement step-up test.
            for p,q in (((x,y,h),(x,y,top)),((x,y,top),(u,v,top)),((u,v,top),(u,v,k))):
                if p==q:
                    continue
                if abs(p[2]-q[2])>max_step:
                    raise ValueError(("Unclimbable rise",p,q))
                offset = ue.Vector(0,0,(half+22)/10)
                start,end = vec(p)+offset,vec(q)+offset
                pawn.set_actor_location(start,False,True)
                pawn.set_actor_location(end,True,False)
                if (pawn.get_actor_location()-end).length()>.25:
                    raise ValueError(("Blocked yard leg",p,q))
                legs+=1

    initial = pawn.get_actor_transform()
    path = survey(plan,fit)
    try:
        for key,mount in result["controls"].items():
            x,y,z = mount["stand"]
            # Compare the loaded component, not just a tag on the same building.
            target = vec(mount["touch"])
            for height in (half+700,mount["shoulder"]):
                origin = vec((x,y,z+height))
                delta = target-origin
                hit = ray(mm(origin),mm(target+delta*(2/max(.01,delta.length()))))
                if not hit:
                    raise ValueError(("Missed surface",key))
                detail = unpack("BreakHitResult",(hit,))
                if detail[9]!=owners[0] or detail[10].get_name()!=mount["component"]:
                    raise ValueError(("Obstructed surface",key))
            walk = path+aisle(plan,mount["stand"])
            sweep(walk)
            sweep(walk[::-1])
            pawn.set_actor_transform(initial,False,True)
        if not owners:
            # Verify the public path up to the reserved site, never invent
            # a stand or mark a working station when its mesh is absent.
            walk = path+aisle(plan)
            sweep(walk)
            sweep(walk[::-1])
    finally:
        pawn.set_actor_transform(initial,False,True)
    result.update(exit=SITE["exit"],steps=path,sweepLegs=legs)
    return result
