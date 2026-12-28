"""UE authoring adapter. Plans use mm, imported pivots and UE use cm."""
import json
import math
import os
import traceback
from pathlib import Path
from functools import lru_cache
import unreal as ue
from daily_space import STANDARD

HERE = Path(__file__).parent
LEVEL = "/Game/Pineveil/Daily/N01"
ESTATE = "/Game/Pineveil/Manor/Geometry/Estate/"
DAILY = "/Game/Pineveil/Daily/"
OUTPUT = Path(os.environ["PINEVEIL_CHECK_DIR"])
api = ue.EditorLoadingAndSavingUtils
editor = None if ue.find_object(None,LEVEL+'.N01') else ue.get_editor_subsystem(ue.EditorActorSubsystem)
plan = json.loads((HERE/"homestead_n01.json").read_text(encoding="utf8"))
fit = json.loads((HERE/"n01_interiors.json").read_text(encoding="utf8"))
if (plan["house"],plan["edition"]) != (fit["house"],fit["edition"]):
    raise ValueError("Wrong room package")


def report(run):
    try:
        result = dict(level=LEVEL, revision=plan["revision"], **run())
        result.setdefault('ok',True)
    except Exception:
        result = dict(ok=False, error=traceback.format_exc())
    (OUTPUT/"n01.json").write_text(json.dumps(result,indent=2), encoding="utf8")


@lru_cache(None)
def asset(path):
    value = ue.load_asset(path)
    if not value:
        raise LookupError(path)
    return value


def material(slot):
    key = str(slot)
    if key in STANDARD["finishes"]:
        return asset(DAILY+"Masters8K/M_"+STANDARD["finishes"][key]["surface"]+"_"+key)
    return asset(ESTATE+"Materials/PineFinish"+key)


def vec(p):
    return ue.Vector(*(v/10 for v in p))


def spawn(kind, ident, role, point, yaw=0):
    actor = editor.spawn_actor_from_class(kind,vec(point),ue.Rotator(yaw=yaw))
    actor.set_actor_label("N01_"+ident)
    actor.set_editor_property("tags",["N01",ident,"Role."+role])
    return actor


def component(actor, mesh, movable, solid):
    part = actor.static_mesh_component
    part.set_mobility(ue.ComponentMobility.MOVABLE)
    part.set_static_mesh(mesh)
    if solid:
        part.set_collision_profile_name("BlockAll")
    else:
        part.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
    if not movable:
        part.set_mobility(ue.ComponentMobility.STATIC)
    return part


def block(name,role,centre,size,slot,solid=True,yaw=0,parent=None):
    if min(size)<=0:
        raise ValueError((name,size))
    actor = spawn(ue.StaticMeshActor,name,role,centre,yaw)
    actor.set_actor_scale3d(ue.Vector(*(v/1000 for v in size)))
    moving = parent is not None or role=="Leaf"
    part = component(actor,asset("/Engine/BasicShapes/Cube"),moving,solid)
    part.set_material(0,material(slot))
    if parent:
        keep = ue.AttachmentRule.KEEP_WORLD
        actor.attach_to_actor(parent,"",keep,keep,keep,False)
    return actor


def item(ident,name,role,x,y,turn=0,z=0):
    local = fit["axesCm"].get(name)
    angle,u,v,base = local[:4] if local else (0,0,0,0)
    c,s = math.cos(math.radians(turn)),math.sin(math.radians(turn))
    pos = (x-10*(u*c-v*s),y-10*(u*s+v*c),z-base*10)
    actor = spawn(ue.StaticMeshActor,ident,role,pos,turn-angle)
    source = DAILY+"Furniture/" if name.startswith(("N01_","Crockery_","Cleaning_")) else ESTATE+"StaticMeshes/"
    mesh = asset(source+name)
    part = component(actor,mesh,True,True)
    for i,s in enumerate(mesh.static_materials):
        key = str(s.material_slot_name).removeprefix("PineFinish")
        if key in STANDARD["finishes"]:
            part.set_material(i,material(key))
    return actor


def line(axis,n,t,depth=0):
    return (t,n+depth) if axis=="x" else (n+depth,t)


def frame(key,axis,n,first,last):
    thick = plan["shell"][2] if key in ("north","south","west","east") else plan["partition"]
    top = plan["heights"]["ceiling"]
    def piece(tag,t,depth,z,w,d,h,finish,role="Wall",solid=True,parent=None):
        size = (w,d,h) if axis=="x" else (d,w,h)
        return block(tag,role,(*line(axis,n,t,depth),z),size,finish,solid,parent=parent)
    holes = [row for row in plan['doors']+plan['windows'] if row[1]==key]
    for i,(label,_,a,width,*details) in enumerate(sorted(holes,key=lambda r:r[2])+[("",key,last,0)]):
        if a>first:
            mid = (a+first)/2
            piece(key+str(i),mid,0,top/2,a-first,thick,top,218)
            for side in (-1,1):
                piece(key+str(i)+"skirt"+str(side),mid,side*(thick/2+8),75,a-first,16,150,302,"Trim",False)
                piece(key+str(i)+"rail"+str(side),mid,side*(thick/2+13),top-55,a-first,26,110,11,"Trim",False)
        if not label:
            break
        first = a+width
        centre = a+width/2
        window = label.startswith("C")
        sill,h = details if window else (0,plan["heights"]["door"])
        head = sill+h
        piece(label+"lintel",centre,0,(top+head)/2,width,thick,top-head,218)
        for j,t in enumerate((a-30,a+width+30)):
            piece(label+"j"+str(j),t,0,sill+h/2,60,thick+40,h,301,"Trim",False)
        piece(label+"cap",centre,0,head+42,width+150,thick+58,84,302,"Trim",False)
        if window:
            piece(label+"below",centre,0,sill/2,width,thick,sill,218)
            piece(label+"ledge",centre,0,sill-23,width+180,thick+144,46,301)
            for j,t in enumerate((a+21,centre,a+width-21)):
                piece(label+"post"+str(j),t,0,sill+h/2,42,86,h,12,"Sash")
            for j,z in enumerate((sill+21,sill+h*.64,head-21)):
                piece(label+"bar"+str(j),centre,0,z,width,78,42,12,"Sash")
        elif details[0]:
            leaf = piece(label,centre,0,h/2,width-8,44,h-10,302,"Leaf")
            sign,side,_ = details
            # Centre-to-hinge unit direction and signed opening turn. Neither
            # the door nor its action needs the room's absolute position.
            end = ("X" if axis=="x" else "Y")+("Min" if sign>0 else "Max")
            swing = "Positive" if (axis=="x")== (sign*side>0) else "Negative"
            leaf.set_editor_property("tags",[*leaf.tags,"Pivot."+end,"Swing."+swing])
            for side in (-1,1):
                for j,z in enumerate((465,1440)):
                    piece(f"{label}panel{side}_{j}",centre,side*26,z,width-205,8,
                          662 if not j else 938,11,"Joinery",False,leaf)
                piece(label+"pull"+str(side),centre+details[0]*(width/2-105),side*55,970,
                      70,70,58,13,"Pull",False,leaf)
