"""Reopen the persisted N01 package and sweep the real UE query scene. No PIE or render."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from n01_assembly import ue, LEVEL, plan, fit, vec, report, line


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
    for ident,k,t,w,sign,side,_ in plan["doors"]:
        axis,n = walls[k]
        p,q = [line(axis,n,t+w/2,s) for s in (-400,400)]
        if sign:
            door = by_id[ident]
            expect(blocked(p,q),ident+" closed")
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
    for i,trip in enumerate(fit["trips"]):
        for p,q in zip(trip,trip[1:]):
            route(p,q,"route"+str(i+1))
    chair = by_id["dining_near"]
    start = chair.get_actor_transform()
    chair.set_actor_location(chair.get_actor_location()+ue.Vector(0,45,0),False,True)
    expect(record(chair)!=items["dining_near"],"pull failed")
    expect(record(by_id["pcChair"])==items["pcChair"] and record(by_id["dining_east"])==items["dining_east"],"linked instances")
    chair.set_actor_location_and_rotation(vec((12000,8200,0)),ue.Rotator(yaw=73),False,True)
    expect(blocked((12000,8900),(12000,7450)),"chair did not block")
    expect(record(by_id["pcChair"])==items["pcChair"],"rotation affected another seat")
    chair.set_actor_transform(start,False,True)
    expect(not blocked((12000,8900),(12000,7450)),"chair still blocks after return")
    expect(record(chair)==items["dining_near"],"return failed")
    result = dict(actors=len(by_id),openings=len(plan["doors"]),windows=len(plan["windows"]),
                  routes=len(fit["trips"]),errors=errors,items=items,lights=lamp,contacts=contact)
    expect(len(contact)==19,"missing support checks")
    if errors:
        result.update(ok=False,error=str(errors))
    return result


report(check)
