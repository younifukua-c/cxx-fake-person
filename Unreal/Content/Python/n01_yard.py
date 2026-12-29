"""The same millimetre schedule drives construction and the return-trip survey."""
import json
from math import dist
from pathlib import Path

SITE = json.loads(Path(__file__).with_name("n01_yard.json").read_text(encoding="utf8"))


def hardscape(plan):
    x,y,_ = plan["shell"]
    apron = SITE["gardenMargin"]
    ground,top = (plan["heights"][k] for k in ("ground","porch"))
    yield "garden","Soil",(x/2,y/2,ground-120),(x+2*apron,y+2*apron,240),0
    for name,sign in (("porch",1),("stoop",-1)):
        a,b,c,d = plan[name]
        yield name,"Deck",((a+c)/2,(b+d)/2,(ground+top)/2),(c-a,d-b,top-ground),11
        left,right = plan["steps"][name]
        for i in range(2):
            h = (top-ground)*(2-i)/3
            depth = SITE["tread"]
            centre = ((left+right)/2,(d if sign>0 else b)+sign*(i+.5)*depth,ground+h/2)
            yield name+str(i),"Stair",centre,(right-left,depth,h),134


def surfaces(plan):
    return {k:(x-w/2,y-d/2,x+w/2,y+d/2,z+h/2)
            for k,_,(x,y,z),(w,d,h),_ in hardscape(plan)}


def soil_finishes(plan, pitch=4000):
    """Visible faces only. Navigation and support keep the continuous solid."""
    _,_,(cx,cy,cz),(width,depth,height),slot = next(row for row in hardscape(plan) if row[1]=="Soil")
    left,top,right,bottom = cx-width/2,cy-depth/2,cx+width/2,cy+depth/2
    if pitch<=0 or any(edge%10 for edge in (left,top,right,bottom,pitch)):
        raise ValueError("Soil grid requires whole centimetres")
    for y in range(int(top),int(bottom),pitch):
        for x in range(int(left),int(right),pitch):
            w,d = min(pitch,right-x),min(pitch,bottom-y)
            yield f"garden.{x}.{y}", "SoilFinish", (x+w/2,y+d/2,cz), (w,d,height), slot


def site(plan):
    """Service wing east of the rear stairs. Keep a clear path in front and along both sides."""
    if (plan["house"],plan["edition"],plan["units"]) != (SITE["house"],SITE["edition"],"mm"):
        raise ValueError("Wrong yard package")
    boxes = surfaces(plan)
    left,north,right,_,soil = boxes["garden"]
    a,b,c,_,_ = boxes["stoop"]
    low,edge,high,_,_ = boxes["stoop1"]
    if not left<a<=low<high<=c<right or not north<edge<b:
        raise ValueError("Stair is detached from stoop or soil")
    lane = SITE["serviceLane"]
    # The path to the east is on the soil side of the lowest riser.
    cross = edge-lane/2
    # Keep the facade and kitchen sight lines open. The side strip is
    # wider than the patch north of the stair if the latter keeps its lane.
    west = max(plan["shell"][0],c,high)+lane
    bounds = [west,north+SITE["border"],right-lane,b]
    if bounds[2]<=west or bounds[3]<=bounds[1]:
        raise ValueError("No room for a pen outside the service lane")
    return bounds,soil,cross


def aisle(plan,stand=None):
    (west,_,_,front),soil,cross = site(plan)
    bend = west-SITE["serviceLane"]/2
    lane = front+SITE["serviceLane"]/2
    path = [("garden",bend,cross,soil),("garden",bend,lane,soil)]
    if stand is not None:
        x,y,z = stand
        path.extend([("garden",x,lane,soil),("garden",x,y,z)])
    return path


def placement(plan,minimum,maximum):
    """Keep the actual footprint and pivot. Positive local Y faces the house."""
    (west,north,east,south),soil,_ = site(plan)
    x,y,z = minimum
    w,d,h = [b-a for a,b in zip(minimum,maximum)]
    if not (0<w<=east-west and 0<d<=south-north and h>0):
        raise ValueError("Coop encroaches on the house, garden edge or path")
    return west-x,south-d-y,soil-z


def survey(plan,fit):
    """Probe points only. Neither controller uses these as waypoints."""
    boxes = surfaces(plan)
    _,ground,cross = site(plan)
    label,key,a,w,*_ = next(row for row in plan["doors"] if row[0]==SITE["exit"])
    axis,n = next(row[1:3] for row in plan["walls"] if row[0]==key)
    left,_,right,_,_ = boxes["stoop0"]
    x = a+w/2
    if axis!="x" or n*2!=plan["shell"][2] or not left<x<right:
        raise ValueError(label+" does not lead onto the rear steps")
    u,v,r,s,_ = boxes["stoop"]
    trip, = [points for points in fit["trips"]
             if u<points[0][0]<r and v<points[0][1]<s and a<points[1][0]<a+w]
    route = [("floor",i,j,plan["heights"]["floor"]) for i,j in reversed(trip[1:])]
    route.append(("floor",x,n+400,plan["heights"]["floor"]))
    for key in ("stoop","stoop0","stoop1"):
        u,v,r,s,z = boxes[key]
        if not u<x<r:
            raise ValueError(key+" no longer lines up")
        # Stay one capsule radius from the higher riser instead of probing
        # the midpoint of a tread narrower than a capsule diameter.
        route.append((key,x,(v+s)/2 if key=="stoop" else v+(s-v)/4,z))
    return route+[("garden",x,cross,ground)]


def trial_reach(stand,touch):
    """Read the current day-one, rested TrialPlayer envelope for authoring only."""
    header = Path(__file__).parents[2]/"Source/Pineveil/ManorContact.h"
    source = header.read_text(encoding="utf8")
    if "TrialPlayer{AdultFit.Arm,AdultFit.Hand,AdultFit.Palm,AdultFit.ShoulderZ," not in source:
        raise ValueError("Recheck the player rig before surveying the station")
    arm,hand,_,height,_ = source.split("ArmFit AdultFit{",1)[1].split("}",1)[0].split(",")
    shoulder = float(height.rstrip("f"))*10
    maximum = sum(float(k.rstrip("f")) for k in [*arm.split("+"),hand])*10
    need = dist((*stand[:2],stand[2]+shoulder),touch)
    if not 0<need<=maximum:
        raise ValueError(("Beyond standing reach (mm)",need,maximum))
    return dict(shoulder=shoulder,required=need,limit=maximum)
