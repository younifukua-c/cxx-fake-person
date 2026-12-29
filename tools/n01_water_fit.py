"""Offline survey of existing vessel interiors, not runtime transfer rules.
All measurements refer to unposed source meshes before export. No UE imports.
"""
import json
from math import pi, sin
from n01_coop_fit import source, require, values, storage, trial_reach


def millilitres(profile, level, mm, area):
    """Integrate polygon frusta from bottom to a horizontal free surface."""
    if not profile[0][1] <= level <= profile[-1][1]:
        raise ValueError("Water level outside the interior")
    total = 0
    for (r, low), (end, high) in zip(profile, profile[1:]):
        if high <= low or min(r, end) < 0:
            raise ValueError("Review interior section")
        h = max(0, min(high, level)-low)
        top = r+(end-r)*h/(high-low)
        total += area*h*(r*r+r*top+top*top)/3
    return total*mm**3/1000


def level_mm(profile, target, mm, area):
    """Invert the measured section. Never extrapolate above its lip."""
    low, high = profile[0][1], profile[-1][1]
    if not 0 <= target <= millilitres(profile, high, mm, area):
        raise ValueError("Fill outside the interior")
    for _ in range(36):
        mid = (low+high)/2
        if millilitres(profile, mid, mm, area) < target:
            low = mid
        else:
            high = mid
    return (low+high)*mm/2


def section(profile, level, mm, sides):
    area = sides*sin(2*pi/sides)/2
    base, rim = profile[0][1], profile[-1][1]
    return dict(bottomMm=base*mm, levelMm=level*mm, rimMm=rim*mm,
                levelMl=millilitres(profile,level,mm,area), brimMl=millilitres(profile,rim,mm,area))


def well(mm, rig):
    site = source("src/core/well-site.js")
    scale, = values(site, r"wellScale=([\d.]+)")
    x, y, z = values(site, r"wellPail=\[(-?\d+),(-?\d+),(-?\d+)\]")
    unit = scale*mm
    mesh = source("src/render/stone-well.js")
    require(mesh, "root.scale.setScalar(size)", "joint(parent,...wellPail)",
            "[13,20],[11,20],[9,3],[0,3]", "[0,35,6],[0,35,-6]",
            "turned(base,water,0,16,0", "axleHeight-throwRadius*cos(angle)",
            "[-15.3,28,9]")
    require(source("src/render/interior-craft.js"), "function turned(root,mat,x,y,z,profile,n=28)")
    axle, throw, grip = values(mesh, r"axleHeight=(\d+),throwRadius=(\d+),gripX=(\d+)")
    pin = [(axle-throw)*unit, (axle+throw)*unit]
    # Local x,z,up from well centre before wellTurn. Water plane uses its centre.
    return dict(pail=section([(9,3),(11,20)],16,unit,28),
                pailGripMm=[x*unit,z*unit,(y+35)*unit], surfaceZmm=(y+16)*unit,
                crankGripXmm=grip*unit, crankZmm=pin,
                lowPinShortfallMm=rig["shoulder"]-rig["limit"]-pin[0])


def river(mm):
    mesh = source("src/render/estate-fishing.js")
    require(source("src/render/estate-craft.js"), "tube=new T.CylinderGeometry(.5,.5,1,8)", "v(d,length,d)")
    require(mesh, "0,2,0,19,4,19)", "0,21,0,.925,1,.925",
            "new T.CylinderGeometry(21.8,19.8,41,2,1,true,-PI/16,2*PI/16-.009)",
            "const angle=i*PI/8", "5+(pose?.fill??0)*30", "[-15,0,0],[15,0,0],5")
    grip, = values(source("src/render/fishing-motion.js"), r"handleHeight=(\d+)")
    fixtures = source("src/core/farm-fixtures.js")
    # The published prototype has no river-to-tank transfer. Do not impute
    # a litre value to its riverBucket flag from a different branch.
    nominal = None
    if "fillTank" in fixtures:
        require(fixtures, "water.tank+bucketLitres", "life.riverBucket=false")
        stock, = values(fixtures, r"bucketLitres=(\d+)")
        nominal = stock*1000
    # The boards extend from .5 to 41.5, but the bottom disk covers the
    # first 4 units. Virtually bridge 16 gaps for the envelope only.
    def radius(y):
        return .925*(19.8+2*(y-.5)/41)

    profile = [(radius(y),y) for y in (4,41.5)]
    arc = (2*pi/16-.009)/2
    area = 16*(2*sin(arc)+sin(.009))/2
    return dict(levelMm=35*mm, levelMl=millilitres(profile,35,mm,area),
                brimMl=millilitres(profile,41.5,mm,area), rimMm=41.5*mm,
                nominalLevelMm=level_mm(profile,nominal,mm,area) if nominal is not None else None,
                nominalMl=nominal, gripZmm=grip*mm, gripDiameterMm=5*mm,
                topGapMm=2*radius(41.5)*sin(.009/2)*mm)


def mug(mm):
    mesh = source("src/render/enamel-cup.js")
    require(mesh, "[29,60],[27,60],[26.5,57],[24,8],[21,5],[0,5]],40)",
            "Math.min(6+49*amount,59-26*Math.abs(slope))")
    scale, = values(source("src/render/stationary-cups.js"), r"mug.root.scale.setScalar\(([\d.]+)\)")
    held, = values(source("src/render/cup-motion.js"), r"vesselScale=([\d.]+)")
    if held != scale:
        raise ValueError("Recheck the hand and table transforms")
    nominal, = values(source("src/core/cup-sources.js"), r"cupSize=(\d+)")
    section_mm = scale*mm
    inner = [(21,5),(24,8),(26.5,57),(27,60)]
    full = section(inner,55,section_mm,40)
    half = section(inner,30.5,section_mm,40)
    area = 20*sin(pi/20)
    return dict(**full, nominalMl=nominal, halfMl=half["levelMl"],
                nominalLevelMm=level_mm(inner,nominal,section_mm,area),
                halfNominalLevelMm=level_mm(inner,nominal/2,section_mm,area))


def dimensions():
    unit, = values(source("tools/estate-export.mjs"), r"const unit=([\d.]+)")
    mm = unit*1000
    rig = trial_reach((0,0,0),(0,0,1000))
    # Best possible single hooked grip in the existing rested trial rig.
    # Palm * 3 is an upper bound even before the material limit and fatigue.
    contact = source("Unreal/Source/Pineveil/ManorContact.h")
    require(contact, "LiftSeconds=35.f/60, Peak=9.81f+6*.09f/(LiftSeconds*LiftSeconds)",
            "Palm*3*Strength", "Grip.Hook ? Squeeze")
    palm, = values(contact,r"ArmFit AdultFit\{[^,]+,[^,]+,([\d.]+)f,")
    return dict(mmPerUnit=mm, uprightMinZmm=rig["shoulder"]-rig["limit"],
                maxHookKg=3*palm/(9.81+6*.09/(35/60)**2),
                well=well(mm,rig), river=river(mm), mug=mug(mm), pen=storage(mm))


if __name__ == "__main__":
    print(json.dumps(dimensions(), indent=2, allow_nan=False))
