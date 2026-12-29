"""Dimensioned source datums for the N01 author. No scene, asset I/O or runtime state."""
import json
from math import cos, dist, hypot, pi, radians, sin, sqrt
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
PY = ROOT / "Unreal/Content/Python"
sys.path.insert(0, str(PY))
from n01_yard import SITE, site, trial_reach


def source(path):
    return (ROOT / path).read_text(encoding="utf8")


def values(text, pattern):
    """Fail closed when the original fitting changes identity or units."""
    matches = list(re.finditer(pattern, text))
    if len(matches) != 1:
        raise ValueError(("Review fitting", pattern, len(matches)))
    return tuple(map(float, matches[0].groups()))


def require(text, *markers):
    for marker in markers:
        if marker not in text:
            raise ValueError("Recheck original fitting: " + marker)


def reach(feet, point, rig):
    # Height of the lowest reachable point at this horizontal offset.
    # No claim about line of sight, grip, movement or fatigue.
    gap = dist(feet, point[:2])
    arm = rig["limit"]
    height = rig["shoulder"]
    minimum = height - sqrt(arm**2-gap**2) if gap <= arm else None
    lift = None if minimum is None else max(0, minimum-point[2])
    return dict(point=point, feet=feet, required=hypot(gap, height-point[2]), minZ=minimum, lift=lift)


def local(point, origin_cm, base_cm):
    """mm in the bottom-pivot frame exported by tools/n01-furniture.mjs."""
    if not len(point) == len(origin_cm) == len(base_cm) == 3:
        raise ValueError("Three coordinates required")
    return [p-10*(a+b) for p, a, b in zip(point, origin_cm, base_cm)]


def gate(mm, rig, radius):
    fence = source("src/render/estate-byre.js")
    front, = values(fence, r"back=-?\d+,front=(\d+),post=")
    pin, axis = values(fence, r"const pin=(-?\d+),axis=front\+(\d+)")
    x,h,y,w,t,d = values(fence, r"beam\(latch,'iron',dark,(-?\d+),(\d+),front\+(\d+),(\d+),(\d+),(\d+)\)")
    require(fence, "[-138,-6,128]", "x,52,front,12,112,12", "for(const h of [23,79])",
            "-72,h,front,117,9,8", "return [pin,0,axis]")
    centre = [x*mm, (front+y)*mm, h*mm]
    hinge = [pin*mm, (front+axis)*mm, 0]
    # Closed latch. Two quarter-face samples let the player select either
    # side of the same control. The spare's eventual bounds define the split.
    face = centre[1]+d*mm/2
    samples = [[centre[0]+s*w*mm/4, face, centre[2]] for s in (-1,1)]
    # Test a stance beyond the entire swept latch, not on the swing arc.
    sweep = hypot(centre[0]+w*mm/2-hinge[0], abs(centre[1]-hinge[1])+d*mm/2)
    # Authoring sample, not gameplay clearance: leave 50 mm beyond the
    # closed-latch sweep and 100 mm beyond the front face of the handle.
    feet = [hinge[0]+sweep+radius+50, face+radius+100]
    return dict(hinge=hinge, closedCentre=centre, size=[w*mm,d*mm,t*mm],
                closedTop=centre[2]+t*mm/2, latchSweepRadius=sweep,
                sampleFaces=[reach(feet, p, rig) for p in samples])


def straddles(gate_fit, spare_centre):
    """Do both closed-face samples remain distinct from the spare's bisector?

    Check with the spare's measured bounds in the same assembly axes.
    A zero projection is ambiguous, so reject a sample on the seam.
    """
    centre = gate_fit["closedCentre"]
    if len(spare_centre) != 3:
        raise ValueError("Provide a three-dimensional bounds centre")
    delta = [b-a for a,b in zip(centre,spare_centre)]
    projections = [sum((b-a)*d for a,b,d in zip(centre,sample["point"],delta))
                   for sample in gate_fit["sampleFaces"]]
    return min(projections)<0<max(projections)


def grain(mm, rig):
    # Original grain is thrown onto the ground. Keep it a destination only.
    scene = source("src/core/livestock.js")
    x,y,z,s,t = values(scene, r"grain:spot\((-?\d+),(-?\d+),(\d+),atPen\((-?\d+),(-?\d+)\)\)")
    return reach([s*mm,t*mm],[x*mm,y*mm,z*mm],rig)


def water(mm, rig):
    core = source("src/core/pen-water.js")
    pipe = source("src/render/pen-water.js")
    x,y,z = values(core, r"const spigot=\{x:(\d+),z:(\d+),h:(\d+)\}")
    feet = [v*mm for v in values(core, r"stand:atPen\((\d+),(\d+)\)")]
    grip, = values(pipe, r"const grip=group\(lever,0,0,(\d+)\)")
    diameter, = values(pipe, r"rod\(lever,'wood',0x\w+,\[0,0,10\],\[0,0,22\],(\d+)\)")
    angle, = values(pipe, r"lever\.rotation\.x=.*?Math\.PI\*([\d.]+)")
    require(pipe, "const lever=group(pen,x,h,z)", "rod(pen,'brass',copper,[247,h,z],[x,h,z],6)")
    require(source("src/render/estate-craft.js"), "v(d,length,d)", "new T.CylinderGeometry(.5,.5,1,8)")
    samples = []
    for degrees in (0, angle*180):
        a = radians(degrees)
        centre = [x*mm, (y+grip*cos(a))*mm, (z-grip*sin(a))*mm]
        # A point on the outer +X generator of the handle. The empty grip
        # marker is on the axis and is not a clickable surface.
        point = [centre[0]+diameter*mm/2, *centre[1:]]
        samples.append(dict(degrees=degrees, grip=centre, **reach(feet, point, rig)))
    return dict(pivot=[x*mm,y*mm,z*mm], diameter=diameter*mm, samples=samples)


def nest(mm, rig):
    flock = source("src/core/livestock.js")
    egg = source("src/render/feed-portions.js")
    if "group(pen,nestSite.x,nestSite.base,nestSite.z)" in egg:
        require(flock, "atPen(nestSite.x,nestSite.approach)")
        x,y,z,approach = values(flock, r"nestSite=.*?x:(-?\d+),z:(\d+),base:(\d+),top:\d+,approach:(\d+)")
    else:
        # The published original predates the shared nestSite record.
        x,z,y = values(egg, r"const basket=group\(pen,(-?\d+),(\d+),(-?\d+)\)")
        sx,sy,foot,approach = values(flock, r"eggs:spot\((-?\d+),(\d+),\d+,atPen\((-?\d+),(\d+)\)\)")
        if (sx,sy,foot) != (x,y,x):
            raise ValueError("Mismatched egg station")
    dx,dy = values(egg, r"for\(const \[x,z,color\] of \[\[(-?\d+),(-?\d+),0xe4bf93\]")
    require(egg, "0,0,0,80,5,44)", "x,12,z,8,11,8,1.04", "new T.SphereGeometry(.5,28,24)",
            "const s=1-.3*p.getY(i)")
    centre = [(x+dx)*mm, (y+dy)*mm, (z+12)*mm]
    # The tapered transverse scale is at most 8*1.15, below the 11-unit
    # long axis. The enclosing sphere survives the original shell rotation.
    bound = 11*mm/2
    return dict(base=[x*mm,y*mm,z*mm], floorSize=[80*mm,44*mm,5*mm],
                shellRadiusBound=bound, topBound=centre[2]+bound,
                shellCentre=reach([x*mm,approach*mm], centre, rig))


def old_tub(mm):
    """The original deep buffer. Not exported as part of the poultry channel."""
    core = source("src/core/pen-water.js")
    x,y,turn,w,d = values(core, r"drinkingTub=\{x:(\d+),z:(-?\d+),turn:([\d.]+),width:(\d+),depth:(\d+)\}")
    full, = values(core, r"penCapacity=\{tank:\d+,tub:(\d+)\}")
    level, = values(core, r"tubLevel=litres=>([\d.]+)-\(penCapacity.tub-litres\)\*risePerLitre")
    require(core, "125**3/(1000*drinkingTub.width*drinkingTub.depth)")
    require(source("src/render/estate-animals.js"), "group(pen,drinkingTub.x,3,drinkingTub.z)",
            "tub.rotation.y=drinkingTub.turn", "k*48,11+i*11,0,5,10.8,drinkingTub.depth",
            "0,11+i*11,k*(end+2.5),101,10.8,5")
    require(source("src/render/pen-water.js"), "tubLevel(0)-tub.position.y-1.5,0,width,3,depth")
    area = w*d*mm**2
    return dict(origin=[x*mm,y*mm,3*mm], sourceTurnRad=turn, inside=[w*mm,d*mm], fullL=full,
                floorZ=level*mm-full*1e6/area, fullZ=level*mm, rimZ=(3+11+2*11+10.8/2)*mm)


def storage(mm):
    model = source("src/render/pen-water.js")
    require(model, "0,4,0,width,2,15)", "0,7,side*7,width,7,1)",
            "side*width/2,7,0,1.5,7,15)", "0,67,0,46,101,68)")
    width,level = values(source("src/core/pen-sips.js"), r"channel=.*?width:(\d+),level:([\d.]+)")
    native = source("Unreal/Source/Pineveil/ManorEcology.h")
    tank,trough,grain = values(native, r"CisternCapacity=(\d+), TroughCapacity=(\d+), GrainCapacity=(\d+)")
    start, = values(native, r", Trough=(\d+),")
    pen = source("Unreal/Source/Pineveil/ManorPen.h")
    if "Hen Reserve" in pen:
        bowl, = values(pen, r"double CapacityLitres=(\d+);")
    else:
        require(pen, "int Eggs=0, Reserve=0;")
        bowl = None
    # Inside faces. The rolled edge can only reduce the free area. Litres.
    area = (width-1.5)*13*mm**2
    return dict(channelInside=[(width-1.5)*mm,13*mm,(10.5-5)*mm],
                channelLevelL=area*(level-5)*mm/1e6, channelRimL=area*(10.5-5)*mm/1e6,
                troughStartL=start, troughL=trough, tankL=tank, tankOuterBoxL=46*101*68*mm**3/1e6,
                spareBowlL=bowl, grainRations=grain, oldTub=old_tub(mm))


def dimensions():
    exporter = source("tools/n01-yard-parts.mjs")
    require(exporter, "[x*cm,z*cm,y*cm]", "shells[0].count=1", "gripCm:origin(grip)",
            "take('Wicket',leaf,{hingeCm:hinge})")
    cm, = values(exporter, r"const cm=([\d.]+)")
    mm = 10*cm
    radius, = values(source("Unreal/Config/DefaultEngine.ini"), r'ManorWalker",AgentRadius=([\d.]+)')
    bounds, soil, _ = site(json.loads(source("Unreal/Content/Python/homestead_n01.json")))
    rig = trial_reach((0,0,0),(0,0,1000))
    del rig["required"]
    return dict(units="mm", basis="Paddock X,Z,Y", prefab=SITE["prefab"],
                site=bounds, soil=soil, agentRadius=radius*10, rig=rig,
                gate=gate(mm,rig,radius*10), tap=water(mm,rig), nest=nest(mm,rig),
                grainLanding=grain(mm,rig), stores=storage(mm))


if __name__ == "__main__":
    print(json.dumps(dimensions(), indent=2, allow_nan=False))
