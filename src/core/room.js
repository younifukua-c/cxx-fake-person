import {furniture} from './furniture.js'
import {kitchenLayout,kitchenStations,kitchenHits} from './kitchen-layout.js'
import {advanceGait,angle,depth,height,makeGait} from './gait.js'
import {floorClearance,plan} from './navigation.js'
import {obstruction,passBy,walkPast,stepAside} from './traffic.js'
import {strideFactor} from './nature.js'
import {clothesLoad} from './clothing-weather.js'
import {feet,walkY} from './walk-plane.js'
import {television,tvClearance} from './estate-layout.js'
import {hearthBoundary,hearthMarks} from './hearth.js'
import {mainPassage,sparePassage} from './bedroom-passages.js'
import {doorTravel} from './doorways.js'
import {turnShoulders} from './passage-stride.js'
import {advanceJump,jumpHeadroom} from './player-jump.js'
import {bathroomFloor,primaryFloor,primaryHits} from './wash-layout.js'
export {feet}

// The polygons describe the floor at boot height, independent of camera zoom.
const floor=[
  [154,602],mainPassage.point(19,-55),mainPassage.point(19,52),
  [153,455],...primaryFloor,[135,387],
  // With the basin inside the en suite, both bed aisles are accessible.
  // Round the footboard outside its posts and stop short of the nightstands.
  ...[[121,336],[94,271],[130,266],[176,337],[215,343],[409,316],[435,303],
    [392,232],[465,223],[489,304],[508,396]].map(([x,y])=>[x,walkY(x,y,'hall')]),
  [430,411],[283,450],mainPassage.point(-19,54),mainPassage.point(-19,-55),[321,551],
  [498,465],[610,453],[621,402],[614,345],[613,184],[656,161],[875,153],[960,172],[969,225],
  // Turn into the twin aisles after both footposts clear the hips.
  ...[[1023,287],[1041,302],sparePassage.point(-15,55),sparePassage.point(4,-66),
    [1162,259],[1160,241],[1188,223],[1141,152],[1150,151],[1203,231],[1286,236],
    [1335,216],[1371,199],[1337,125],[1390,124],[1464,283],[1368,316],[1257,333],[1202,337],
    sparePassage.point(18,-66),sparePassage.point(17,55),
    // Follow the bedroom jamb to the washroom return. The whole floor
    // behind the reception wall is part of the dining room.
    [1120,384],[1120,465],[853,518],[820,528],[810,543],[828,560],[861,566]
  ].map(([x,y])=>[x,walkY(x,y,'hall')]),
  [938,551],[1046,522],[1148,491],...bathroomFloor,[1275,504],
  [1384,563],[1364,639],[1324,683],[1350,742],[1434,781],[1558,767],[1573,813],[1490,840],[1435,835],[1406,838],[1316,739],[1225,737],[701,837],
  [655,826],[592,810],[502,846],[335,887],[275,897],[261,870],[309,854],
  // Round the actual end of the store divider (487,774) and follow its
  // return to the wall behind the shelves. The west lounge is open floor.
  [414,826],[487,810],[531,789],[529,765],[506,752],[433,714],[404,710],
  [100,762],[111,618],
]
const fittings=Object.values(furniture)
const fixed=[tvClearance,hearthBoundary]
export const level=plan(floor,[...fittings.map(item=>item.boundary),...fixed])
// The chair slides out for its occupant. Keep through traffic away from
// the parked chairs, including the strip a diner uses to step into a seat.
const through=[...fittings.map(item=>item.aisle??item.boundary),...fixed]
const aisles=plan(floor,through)
// Reclip the other obstacles against the room so a table hidden inside
// the sofa's walking allowance still stops a vault.
export const clearOverSofa=floorClearance(floor,through.filter(edge=>edge!==furniture.sofa.boundary)).clear
// An unseated arrival (including a restored save) cannot spawn inside a
// parked chair. Explicit seat paths still have access to its entry strip.
export const standingPoint=point=>aisles.nearest(point)
export function walkingArea(area,p){
  if(area!==level||p.seatGoal||p.seatContact)return area
  return aisles.walkable([p.x,p.y])?aisles:level
}
// The public side of the porch has its own paths. An unregistered guest
// cannot reach an interior waypoint, even while reacting to an incident.
export const porch=plan([[1474,788],[1556,777],[1568,809],[1491,836],[1474,826]],[])
export const stops={
  desk:[1197,530],visitor:[1413,822],rates:[1413,822],ledger:[1413,822],drawer:[1003,548],
  stove:hearthMarks.stove.at,radio:[1337,573],tv:television.stand,father:furniture.fireside.seat.approach,mother:kitchenLayout.drink,
  exit:[1300,691],store:[371,852],phone:[1294,565],map:[801,437]
}
// Heading at the contact point, separate from the direction of travel.
export const facing={store:-2.24,radio:-1.05,drawer:-1.55,phone:-1.92,
  ledger:-.52,rates:-.52,stove:hearthMarks.stove.face,kitchen:-1.16,exit:.2,map:-1.49,tv:-2.88}
const [tvX,tvY]=television.screen
export const fixtures=[
  ...primaryHits,
  ['rates',1310,360,1420,498],
  ['ledger',1105,495,1234,565],['phone',1235,511,1292,574],
  ['radio',1292,487,1376,559],['tv',tvX-39,tvY-34,tvX+52,tvY+34],['drawer',941,367,1071,490],
  ['stove',336,368,494,491],
  ...Object.entries(kitchenStations).map(([id,item])=>[id,...item.hit]),
  ...kitchenHits,['store',245,716,365,837],
  ['exit',1350,600,1640,838],['map',730,273,943,371],
]
// Only the single-night stage mounts a second ledger over the entrance.
const classicFixtures=[['ledger',1413,697,1498,751],...fixtures]
export function target(x,y,classic=false){
  return (classic?classicFixtures:fixtures).find(([,l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b)
}
export function keeper(id='zhou',at=stops.visitor,heading=2.34,maxSpeed=189,area=level,people=[]){
  let route=[],next,waiting,bay,hold=0
  const [x,y]=area===level?level.nearest(at):at
  const person={id,x,y,dir:-1,heading,walking:false,pace:0,speed:0,task:'idle',target:heading}
  function clearTraffic(){
    waiting=bay=null;hold=0;person.blocker=null;person.yielding=false
  }
  function stop(){route=[];next=null;clearTraffic();person.walking=false;person.speed=0;person.running=false}
  function go(u,v,then,via=[]){
    person.running=false
    route=[]
    clearTraffic()
    let from=[person.x,person.y]
    const lanes=walkingArea(area,person)
    for(const point of [...via,[u,v]]){
      const segment=walkPast(lanes,person,people,from,point)
      route.push(...segment)
      from=segment.at(-1)
    }
    next=then
    person.walking=true
    return route.at(-1)
  }
  function tick(dt,footstep){
    const p=person
    if(p.jump)advanceJump(p,dt,footstep,people)
    p.gait??=makeGait(p,feet(p))
    if(hold>0){
      hold-=dt
      if(hold<=0)p.yielding=false
    }
    const obstacle=hold<=0&&!p.rising&&!p.doorAction&&route.length&&obstruction(p,people,route[0])
    p.blocker=obstacle?.id
    if(obstacle){
      // A third walker may have cleared a detour while the person ahead
      // is still standing in the same place.
      if(waiting?.other!==obstacle||Math.hypot(waiting.x-obstacle.x,waiting.y-obstacle.y)>8||
        (waiting.delay-=dt)<=0){
        const lanes=walkingArea(area,p)
        let replanned=passBy(lanes,p,people,route)
        if(!replanned&&!p.yielding){
          bay=stepAside(lanes,p,people,route,obstacle)
          replanned=p.yielding=!!bay
        }
        waiting=replanned?null:{other:obstacle,x:obstacle.x,y:obstacle.y,delay:.81}
      }
      if(waiting)p.speed=0
    }else waiting=null
    const limit=p.rising||waiting||hold>0?0:doorTravel(p,route,dt)
    const goal=limit?route[0]:null
    turnShoulders(p,goal&&area===level?walkingArea(area,p):null,dt)
    let remaining=0
    if(goal){
      const dx=goal[0]-p.x,dy=(goal[1]-p.y)/depth
      const distance=Math.hypot(dx,dy)
      if(distance>.01){
        // At the counter the floor runs behind the tabletop. Aim along
        // the projected path so the support foot stays beside the hip.
        const look=Math.min(1,38/distance)
        const ahead=feet({zone:p.zone,x:p.x+dx*look,y:p.y+dy*depth*look})
        p.target=Math.atan2((ahead-feet(p))/depth,dx*look)
      }
      remaining=distance
      let corner=1
      // Look past the next corner before arriving. The path itself stays
      // inside the room, even at a sharp furniture edge.
      if(route.length>1){
        const [x,y]=route[1]
        const turn=angle(Math.atan2((y-goal[1])/depth,x-goal[0])-p.target)
        const lead=Math.max(0,1-distance/61)
        corner=1-.68*lead*Math.min(1,Math.abs(turn))
        p.target+=turn*lead*.44
        remaining+=Math.hypot(x-goal[0],(y-goal[1])/depth)
      }
      const pivot=Math.max(0,Math.cos(p.target-p.heading))
      const pace=maxSpeed*(p.condition??1)*Math.min(1.06,height(p)/195)*p.actionStyle.pace*
        strideFactor(p)*(1-.05*clothesLoad(p))*(p.serving==='table'?.91:p.running?1.72-.54*(p.fatigue||0):1-.28*(p.fatigue||0))
      const targetSpeed=Math.min(Math.sqrt(2*520*Math.min(remaining,limit)),pace*corner*(.06+.94*pivot)*(1-.11*Math.abs(p.gait.squeeze)))
      const accel=dt*(targetSpeed>p.speed?550:850)
      p.speed+=Math.max(-accel,Math.min(accel,targetSpeed-p.speed))
      if(Math.abs(dx)>1)p.dir=Math.sign(dx)
      let travel=Math.min(distance,dt*p.speed)
      // A turn in midair can introduce a lower header after takeoff.
      if(p.jump?.height&&travel>0&&p.jump.height>jumpHeadroom(p,p.x+dx*travel/distance,p.y+dy*depth*travel/distance)){
        travel=p.speed=0
      }
      remaining=Math.max(0,remaining-travel)
      p.pace+=travel
      // Distance on the floor, independent of clicks, frame rate and door transitions.
      if(p.running)p.runTravel=(p.runTravel||0)+travel
      else if(p.fatigue>.7)p.runTravel=(p.runTravel||0)+travel*.32
      if(distance-travel>.012){
        p.x+=dx*travel/distance
        p.y+=dy*depth*travel/distance
      }else{
        p.x=goal[0];p.y=goal[1]
        // Feet can arrive before the hands may start the requested action.
        if(p.jump&&route.length===1&&next)p.speed=0
        else{
          route.shift()
          if(bay===goal){hold=2.4;bay=null;p.speed=0}
          if(!route.length){const fn=next;stop();fn?.()}
        }
      }
    }
    const yaw=angle(p.target-p.heading)*(1-Math.exp(-dt*10))
    p.heading+=Math.max(-dt*5.6,Math.min(dt*5.6,yaw))
    advanceGait(p,feet(p),dt,remaining,p.jump?undefined:footstep)
  }
  // A scripted relocation can target the seat itself (e.g. tablePlace).
  // Only free placement / loading an unseated actor uses standingPoint.
  return {person,go,stop,tick,nearest:point=>area.nearest(point),
    standing:point=>area===level?standingPoint(point):area.nearest(point),
    setArea(next){stop();area=next}}
}
