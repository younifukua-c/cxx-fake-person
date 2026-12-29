"""Reopen the persisted N01 package and sweep the real UE query scene. No PIE or render."""
import json
import math
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from n01_assembly import ue, LEVEL, plan, fit, vec, report, line
from n01_coop import check_yard
from n01_yard import SITE, soil_finishes


def wash_candidates(basin, foot):
    """Report the sampled points only on the original mesh, never infer a successful reach."""
    sample = json.loads(Path(__file__).with_name("n01-wash-contacts.json").read_text(encoding="utf8"))
    part = basin.static_mesh_component
    path = part.static_mesh.get_path_name().split(".")[0]
    if path != sample["mesh"] or sample["space"] != "mesh_local_cm":
        return dict(status="needs_resampling",mesh=path)
    result = dict(status=sample["status"],mesh=path)
    transform = part.get_world_transform()
    for name in ("tap","water"):
        p = ue.MathLibrary.transform_location(transform,ue.Vector(*sample["points"][name]))
        result[name] = dict(worldCm=[p.x,p.y,p.z],horizontalCm=math.hypot(p.x-foot[0],p.y-foot[1]))
    return result


def check():
    world = ue.find_object(None,LEVEL+".N01")
    if not world or not ue.GameplayStatics.get_player_controller(world,0):
        raise RuntimeError("Expected the uncooked game world")
    by_id = {}
    for actor in ue.GameplayStatics.get_all_actors_of_class(world,ue.Actor):
        if actor.actor_has_tag("N01"):
            key = str(actor.tags[1])
            if key in by_id:
                raise RuntimeError("Duplicate instance "+key)
            by_id[key] = actor
    errors = []
    def expect(value, message):
        if not value:
            errors.append(message)
    def blocked(p,q,radius=20):
        return ue.SystemLibrary.capsule_trace_single(world,vec((*p,935)),vec((*q,935)),
            radius,88,ue.TraceTypeQuery.TRACE_TYPE_QUERY1,True,[],ue.DrawDebugTrace.NONE,False)
    def ray(p,q):
        return ue.SystemLibrary.line_trace_single(world,vec(p),vec(q),
            ue.TraceTypeQuery.TRACE_TYPE_QUERY1,True,[],ue.DrawDebugTrace.NONE,False)
    def route(p,q,what):
        for a,b in ((p,q),(q,p)):
            hit = blocked(a,b)
            if hit:
                errors.append([what,a,b,str(hit)[:95]])
            expect(ray((*b,120),(*b,-150)),"unsupported "+str(b))
    def point(p):
        return [round(t,3) for t in (p.x,p.y,p.z)]
    def record(actor):
        centre,extent = actor.get_actor_bounds(False)
        return dict(centre=point(centre),extent=point(extent),origin=point(actor.get_actor_location()),
                    yaw=round(actor.get_actor_rotation().yaw,4),mesh=actor.static_mesh_component.static_mesh.get_path_name())
    def item(k):
        return by_id[k].static_mesh_component
    def same(a,b):
        return item(a).static_mesh==item(b).static_mesh and item(a).get_material(0)==item(b).get_material(0)
    items = {r[0]:record(by_id[r[0]]) for r in fit["items"]}
    for _,x,y,u,v in fit["keepClear"]:
        for key in ("rack","broom","mop"):
            a,b,_ = items[key]["centre"]
            w,h,_ = items[key]["extent"]
            expect(x<=(a-w)*10 and (a+w)*10<=u and y<=(b-h)*10 and (b+h)*10<=v,key+" rack envelope")
    expect(item("floor").get_material(0).get_name()=="M_Floor_200","master floor")
    expect(same("guest","player") and same("dining_east","pcChair") and same("bowl0","bowl7"),"instance mismatch")
    contact = {}
    def supports(key,x,y,z):
        others = [a for a in by_id.values() if a!=by_id[key]]
        hit = ue.SystemLibrary.line_trace_single(world,vec((x,y,z+4)),vec((x,y,z-4)),
            ue.TraceTypeQuery.TRACE_TYPE_QUERY1,True,others,ue.DrawDebugTrace.NONE,False)
        contact[f"{key}@{x},{y},{z}"] = bool(hit)
        expect(hit,["contact",key,x,y,z])
    for k,_,role,x,y,*rest in fit["items"]:
        if role=="Bed":
            supports(k,x,y,490)
        elif role=="Seat" and k!="sofa":
            supports(k,x,y,460)
        elif role=="Dish":
            supports("pantry",x,y,rest[1])
    expect("fixture6.packet" in by_id,"missing print")
    for r in fit["joinery"]:
        expect(any(key.startswith(r[0]+".") for key in by_id),"missing "+r[0])
    mounted = {}
    footprints = {"fixture"+str(i):row[1:] for i,row in enumerate(plan["fixed"])}
    footprints.update({k:bounds for k,role,*bounds in fit["joinery"]})
    for key,parts in fit["mounts"].items():
        x,y,u,v = footprints[key]
        for part,mesh,role,dx,dy,z,yaw in parts:
            tag = key+"."+part
            placed = mounted[tag] = record(by_id[tag])
            comp = item(tag)
            expect(comp.static_mesh.get_name()=="N01_"+mesh and by_id[tag].actor_has_tag("Role."+role),tag+" binding")
            expect(all(comp.get_material(i) for i in range(comp.get_num_materials())),tag+" missing finish")
            placed["finishes"] = [comp.get_material(i).get_name() for i in range(comp.get_num_materials())]
            placed["triangles"] = comp.static_mesh.get_num_triangles(0)
            expect(placed["triangles"]>1000,tag+" simplified")
            a,b,c = placed["centre"]
            w,h,d = placed["extent"]
            expect(abs(10*(c-d)-z)<.6, tag+" base")
            expect(x-.5<=(a-w)*10 and (a+w)*10<=u+.5 and y-.5<=(b-h)*10 and (b+h)*10<=v+.5,tag+" bounds")
            if z and role!="Board":
                supports(key+".desk",int((x+u)/2+dx),int((y+v)/2+dy),z)
    expect(same("wardrobe.case","oak.case") and same("wardrobe.case","cedar.case"),"wardrobes")
    expect(same("fixture0.vessel","fixture15.vessel"),"baths")
    expect(not any(k.startswith("archive.") for k in by_id),"unexpected cabinet")
    # Keep the original negative control: the footboard 140 mm further
    # south occludes the head of this sweep, including after save/reload.
    bed=by_id["player"]
    original=bed.get_actor_transform()
    bed.set_actor_location(bed.get_actor_location()+ue.Vector(0,14,0),False,True)
    expect(blocked((17150,2600),(17150,3530)),"bed control failed")
    bed.set_actor_transform(original,False,True)
    route((17150,2600),(17150,3530),"pinboard")
    # Sweep the actual mesh along the skirting. The former assembled wall
    # is excluded so its own trim cannot mask a headboard intersection.
    nearby = [a for a in by_id.values() if a!=bed]
    hit = ue.SystemLibrary.box_trace_single(world,vec((17530,248,60)),vec((17530,248,980)),
            vec((555,8,5)),ue.Rotator(),ue.TraceTypeQuery.TRACE_TYPE_QUERY1,True,nearby,
            ue.DrawDebugTrace.NONE,False)
    expect(not hit,"bed and north skirting")
    service = {}
    for use,owner,*_ in fit["service"]:
        node = by_id["use."+use]
        expect(node.get_attach_parent_actor()==by_id[owner],use+" unbound")
        service[use] = point(node.get_actor_location())
    def service_route(a,b):
        route(tuple(t*10 for t in service[a][:2]),tuple(t*10 for t in service[b][:2]),a+" to "+b)
    legs = (("Store","Prep"),("Prep","Serve"),("Serve","Pause"),("Store","Serve"))
    for a,b in legs:
        service_route(a,b)
    wash = {}
    for key,role in (("wc","WC"),("basin","Basin")):
        spot = by_id["wash."+key]
        parent = spot.get_attach_parent_actor()
        expect(parent and parent.actor_has_tag("Role."+role),key+" missing owner")
        wash[key] = point(spot.get_actor_location())
        if key=="basin" and parent and parent.actor_has_tag("Role.Basin"):
            wash["candidates"] = wash_candidates(parent,wash[key])
    door = str(by_id["wash.min"].tags[3])
    expect(by_id[door].actor_has_tag("Role.Leaf"),"missing privacy leaf")
    route(tuple(t*10 for t in wash["wc"][:2]),tuple(t*10 for t in wash["basin"][:2]),"WC and washstand")
    chair = by_id["pcChair"]
    origin = chair.get_actor_transform()
    chair.set_actor_location(chair.get_actor_location()+ue.Vector(0,45,0),False,True)
    expect(not blocked((15400,2310),(17360,3370)),"desk chair backs onto bed")
    chair.set_actor_transform(origin,False,True)
    lamp = {}
    for k,a in by_id.items():
        if a.actor_has_tag("Role.Lamp"):
            c = a.get_component_by_class(ue.PointLightComponent)
            lamp[k] = [point(a.get_actor_location()),c.get_editor_property("intensity"),str(a.tags[3])]
    expect(len(lamp)==len(plan["zones"]) and all(v[1]>0 for v in lamp.values()),"missing lamp")
    walls = {k:(axis,n) for k,axis,n,_,_ in plan["walls"]}
    for ident,k,t,w,h,z in plan["windows"]:
        axis,n = walls[k]
        p,q = [line(axis,n,t+w*.25,s) for s in (-190,190)]
        expect(not ray((*p,h+z*.36),(*q,h+z*.36)),ident+" pane")
        expect(ray((*p,h/2),(*q,h/2)),ident+" below")
    # Use a real engine Pawn profile as well as the visibility-channel
    # queries. This exercises scene collision, not PC input or locomotion.
    initial = by_id["arrival"].get_actor_transform()
    # These UFUNCTIONs have no generated Python methods in UE 5.9.
    spawn = ue.get_default_object(ue.GameplayStatics).call_method
    pawn = spawn("BeginDeferredActorSpawnFromClass",(world,ue.Character,initial,
                 ue.SpawnActorCollisionHandlingMethod.ALWAYS_SPAWN,None,
                 ue.SpawnActorScaleMethod.MULTIPLY_WITH_ROOT))
    spawn("FinishSpawningActor",(pawn,initial,ue.SpawnActorScaleMethod.MULTIPLY_WITH_ROOT))
    capsule = pawn.get_component_by_class(ue.CapsuleComponent)
    capsule.set_capsule_size(20,88,True)
    probes = dict(closed=0,open=0,journey=0,work=0,seat=0)
    baseline = []
    # Engine.GameModeBase adds one extra pawn on the porch. PineveilMode
    # sets DefaultPawnClass=nullptr, so retain this one as a moving blocker
    # for the negative control, then move it away for the normal walk.
    visitor = spawn("GetPlayerPawn",(world,0))
    expect(isinstance(visitor,ue.DefaultPawn),"unexpected pawn in probe world")
    original_pawn = visitor.get_actor_transform()
    def sweep(p,q,kind,clear=True):
        start,finish = [vec((*a,902)) for a in (p,q)]
        capsule.set_editor_property("trace_complex_on_move",False)
        pawn.set_actor_location(start,False,True)
        move = pawn.set_actor_location(finish,True,False)
        short = (pawn.get_actor_location()-finish).length()
        if clear and short>.25:
            hit = move[0] if isinstance(move,tuple) else move
            what = spawn("BreakHitResult",(hit,))[9]
            baseline.append([kind,p,q,round(short,2),str(what.tags[1]) if what.actor_has_tag("N01") else what.get_name()])
        capsule.set_editor_property("trace_complex_on_move",True)
        pawn.set_actor_location(start,False,True)
        pawn.set_actor_location(finish,True,False)
        delta = (pawn.get_actor_location()-finish).length()
        if (delta<.25 if clear else delta>10):
            probes[kind]+=1
        else:
            errors.append([kind,p,q,round(delta,2)])
        pawn.set_actor_transform(initial,False,True)

    for ident,k,t,w,sign,side,_ in plan["doors"]:
        axis,n = walls[k]
        p,q = [line(axis,n,t+w/2,s) for s in (-400,400)]
        if sign:
            door = by_id[ident]
            expect(blocked(p,q),ident+" closed")
            sweep(p,q,"closed",False)
            sweep(q,p,"closed",False)
            pivot = t if sign>0 else t+w
            end = ("X" if axis=="x" else "Y")+("Min" if sign>0 else "Max")
            expect(door.actor_has_tag("Pivot."+end),ident+" axis")
            expect(door.actor_has_tag("Swing.Positive")==((axis=="x")== (sign*side>0)),ident+" swing")
            pull = by_id[ident+"pull1"]
            expect(pull.get_attach_parent_actor()==door,ident+" pull")
            pos = line(axis,n,pivot,w*side/2)
            rot = ue.Rotator(yaw=(90 if axis=="x" else -90)*sign*side)
            door.set_actor_location_and_rotation(vec((*pos,plan["heights"]["door"]/2)),rot,False,True)
        route(p,q,ident)
        sweep(p,q,"open")
        sweep(q,p,"open")
    probes["occupied"] = 0
    start,finish = fit["trips"][0][:2]
    sweep(start,finish,"occupied",False)
    sweep(finish,start,"occupied",False)
    visitor.set_actor_location(vec((-2000,-2000,550)),False,True)
    pawn.get_component_by_class(ue.CharacterMovementComponent).set_editor_property("max_step_height",20)
    coop = check_yard(by_id,pawn,ray,spawn)
    for key in ("porchBeam","porchRoof"):
        expect(by_id[key].actor_has_tag("Role.Canopy"),key+" excluded from view cutaway")
        piece = by_id[key].static_mesh_component
        expect(piece.get_editor_property("mobility")==ue.ComponentMobility.STATIC,key+" must shelter ground")
        expect(str(piece.get_collision_profile_name())=="BlockAll",key+" missing physical collision")
        expect(piece.get_editor_property("cast_hidden_shadow"),key+" missing hidden shadow")
        # An upward probe at the underside must still hit while the view is cut away.
        center,half = by_id[key].get_actor_bounds(False)
        x,y,z = center.x*10,center.y*10,(center.z-half.z)*10
        by_id[key].set_actor_hidden_in_game(True)
        try:
            expect(ray((x,y,z-20),(x,y,z+20)),key+" hidden piece lost underside")
        finally:
            by_id[key].set_actor_hidden_in_game(False)
    expect(by_id["porchBeam"].actor_has_tag("Role.Joinery"),"porch beam lost joinery role")
    expect(by_id["porchBeam"].get_attach_parent_actor()==by_id["porchRoof"],"unbound porch beam")
    canopy = sorted(k for k,a in by_id.items() if a.actor_has_tag("Role.Canopy")
                    and (a==by_id["porchRoof"] or a.get_attach_parent_actor()==by_id["porchRoof"]))
    expect(canopy==["porchBeam","porchRoof"],"unexpected porch cutaway group")
    kit = SITE.get("cropKit")
    crops = [k for k,a in by_id.items() if a.actor_has_tag("Role.Crops")]
    expect(crops==([kit["id"]] if kit else []),"unexpected, duplicate or missing crop assembly")
    if kit and kit["id"] in by_id:
        owner = by_id[kit["id"]]
        blueprint = kit["prefab"].split(".")[0]
        expected = blueprint+"."+blueprint.rsplit("/",1)[-1]+"_C"
        expect(len(owner.tags)==4 and str(owner.tags[3])==owner.get_class().get_path_name()==expected,
               "crop actor differs from registered assembly")
    for i,trip in enumerate(fit["trips"]):
        for p,q in zip(trip,trip[1:]):
            route(p,q,"route"+str(i+1))
            sweep(p,q,"journey")
            sweep(q,p,"journey")
    for a,b in legs:
        p,q = [tuple(t*10 for t in service[key][:2]) for key in (a,b)]
        sweep(p,q,"work")
        sweep(q,p,"work")
    chair = by_id["dining_near"]
    start = chair.get_actor_transform()
    chair.set_actor_location(chair.get_actor_location()+ue.Vector(0,45,0),False,True)
    expect(record(chair)!=items["dining_near"],"pull failed")
    expect(record(by_id["pcChair"])==items["pcChair"] and record(by_id["dining_east"])==items["dining_east"],"linked instances")
    chair.set_actor_location_and_rotation(vec((12000,8200,0)),ue.Rotator(yaw=73),False,True)
    expect(blocked((12000,8900),(12000,7450)),"chair did not block")
    sweep((12000,8900),(12000,7450),"seat",False)
    expect(record(by_id["pcChair"])==items["pcChair"],"rotation affected another seat")
    chair.set_actor_transform(start,False,True)
    expect(not blocked((12000,8900),(12000,7450)),"chair still blocks after return")
    expect(record(chair)==items["dining_near"],"return failed")
    sweep((12000,8900),(12000,7450),"seat")
    visitor.set_actor_transform(original_pawn,False,True)
    pawn.destroy_actor()
    panels = {k for k,a in by_id.items() if a.actor_has_tag("Role.SoilFinish")}
    expected = list(soil_finishes(plan))
    if panels:
        expect(panels=={k for k,*_ in expected},"incomplete ground cover")
        for k,_,centre,size,_ in expected:
            if k not in panels:
                continue
            a = by_id[k]
            p = a.static_mesh_component
            expect(p.get_collision_enabled()==ue.CollisionEnabled.NO_COLLISION,k+" extra collision")
            expect(p.get_material(0).get_path_name()=="/Game/Pineveil/Outdoors/M_Litter.M_Litter",k+" surface")
            expect((a.get_actor_location()-vec(centre)).length()<.01,k+" misplaced")
            expect((a.get_actor_scale3d()-vec(size)/100).length()<.0001,k+" wrong size")
    result = dict(simpleCollision=baseline,pawnSweeps=probes,actors=len(by_id),openings=len(plan["doors"]),windows=len(plan["windows"]),
                  porchCutaway=canopy,soilFinishes=len(panels),expectedSoilFinishes=len(expected),
                  routes=len(fit["trips"]),errors=errors,items=items,lights=lamp,contacts=contact,
                  mounts=mounted,service=service,wash=wash,furnishing=fit["furnishing"],coop=coop,crops=crops)
    expect(len(contact)==22,"missing support checks")
    if errors:
        result.update(ok=False,error=str(errors))
    return result


report(check)
