"""Furniture in local joinery frames. No movable item enters the construction record."""
import math
from n01_assembly import block, item, plan, fit, spawn, ue


def install(name,kind,x,y,u,v):
    cx,cy = (x+u)/2,(y+v)/2
    if name in fit["mounts"]:
        for part,mesh,role,dx,dy,height,turn in fit["mounts"][name]:
            item(name+"."+part, "N01_"+mesh, role, cx+dx,cy+dy,turn,height)
        return
    if kind in ("wc","basin","sink"):
        if kind=="wc":
            return item(name,"Water_closet","WC",u-263,cy,90)
        elif kind=="basin":
            return item(name,"Washstand","Basin",cx,v-233,180)
        elif y>plan["shell"][2]:
            item(name,"Washstand","Basin",x+233,cy,-90)
        return
    across = u-x>v-y
    w,d = (u-x,v-y) if across else (v-y,u-x)
    def cut(key,a,b,z,width,depth,h,finish,solid=True):
        centre = (x+a,y+b,z) if across else (x+b,y+a,z)
        size = (width,depth,h) if across else (depth,width,h)
        block(name+"."+str(key),kind,centre,size,finish,solid)
    if kind=="shelves":
        high = 2130
        cut("back",w/2,18,high/2,w,36,high,302)
        for j in (0,1):
            cut("side"+str(j),22+j*(w-44),d/2,high/2,44,d,high,11)
        for i in range(6):
            cut(i,w/2,d/2,43+i*(high-70)/5,w-88,d,44,301)
        if across:
            # Shelf 3. This location belongs to the case, not the map origin.
            z = 43+2*(high-70)/5+22
            cut("packet",w*.59,d-165,z+2,210,149,4,246)
    elif kind=="counter" and not across:
        cut("base",w/2,d/2,422,w,d-70,844,302)
        cut("slab",w/2,d/2,868,w,d,48,245)
        for i in range(6):
            cut(i,w*(1+2*i)/12,28,438,w/6-11,32,789,11)
            cut("handle"+str(i),w*(1+2*i)/12,5,705,120,28,23,13)
    elif kind not in ("counter","range"):
        raise ValueError("Missing native fixture "+name)


def shared_wash():
    """Select the shared wet room, never the en-suite or kitchen sink."""
    room, = [r for r in plan["zones"] if r[0]==fit["sharedWashZone"] and r[-1]=="wet"]
    _,label,x,y,u,v,_ = room
    door, = [d[0] for d in plan["doors"] if d[-1]==label and d[4]]
    low = spawn(ue.TargetPoint,"wash.min","Wash",(x,y,0))
    low.set_editor_property("tags",[*low.tags,door])
    spawn(ue.TargetPoint,"wash.max","Wash",(u,v,0))
    return x,y,u,v


def mount_wash(owner,row,bounds):
    # Source front is +Y. Toilet turns 90 degrees and washstand turns 180.
    kind,left,top,_,_ = row
    mesh,turn = ("Water_closet",90) if kind=="wc" else ("Washstand",180)
    x,y,u,v = bounds
    depth = fit["axesCm"][mesh][5]*10
    centre = owner.get_actor_bounds(False)[0]
    angle = math.radians(turn)
    # Keep clear of both the mesh and the larger construction envelope.
    # N01 capsule + lateral arrival tolerance + 10 mm for rounding.
    reserved = centre.x*10-left if kind=="wc" else centre.y*10-top
    offset = max(depth/2+360,reserved+200+80+10)
    a,b = centre.x*10-math.sin(angle)*offset,centre.y*10+math.cos(angle)*offset
    if min(a-x,u-a,b-y,v-b)<280:
        raise ValueError("No standing clearance at "+kind)
    spot = spawn(ue.TargetPoint,"wash."+kind,"Wash",(a,b,0),turn-90)
    keep = ue.AttachmentRule.KEEP_WORLD
    spot.attach_to_actor(owner,"",keep,keep,keep,False)


def furnish():
    for row in fit["items"]:
        actor = item(*row)
        ident,_,_,x,y,yaw = row[:6]
        angle = math.radians(yaw)
        for purpose,owner,a,b,look in fit["service"]:
            if owner != ident:
                continue
            dx = a*math.cos(angle)-b*math.sin(angle)
            dy = b*math.cos(angle)+a*math.sin(angle)
            anchor = spawn(ue.TargetPoint,"use."+purpose,"Service",(x+dx,y+dy,0),yaw+look)
            keep = ue.AttachmentRule.KEEP_WORLD
            anchor.attach_to_actor(actor,"",keep,keep,keep,False)
    wet = shared_wash()
    for i,row in enumerate(plan["fixed"]):
        kind,x,y,u,v = row
        if kind=="shelves" and any(role=="Storage" and x<a<u and y<b<v
                                   for _,_,role,a,b,*rest in fit["items"]):
            continue  # Existing cabinet already fills this recess.
        owner = install("fixture"+str(i),*row)
        if kind in ("wc","basin") and wet[0]<=x<u<=wet[2] and wet[1]<=y<v<=wet[3]:
            mount_wash(owner,row,wet)
    for row in fit["joinery"]:
        install(*row)
