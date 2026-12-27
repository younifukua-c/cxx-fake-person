import {door} from './property-space.js'
import {shareFooting} from './step-over.js'
import {primaryPassage} from './primary-bath.js'
import {bathroomPassage} from './wash-layout.js'
import {feet} from './walk-plane.js'
import {hayBarn} from './estate-layout.js'
import {ironEntry} from './property-line.js'
import {rainfallAt} from './rain-cycle.js'
import {doorFacing,doorHandle,doorHeight,doorLocal,doorSide,doorStop,doorWidth,inDoorSweep} from './door-space.js'
export {doorStand,doorHandle,doorHeight,gateAngle} from './door-space.js'

// The save holds only physical positions. A new household must never
// resume an old hand animation, delayed route or pending close request.
const rooms=new WeakMap(),occupants=new WeakMap()
const durations={front:.68,gate:1.04,barn:1.27}
const ids=Object.keys(durations)
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>x*x*(3-2*x)
export const doorAmount=(life,id)=>clamp(life?.doors?.[id]||0)
export const gateNeedsClosing=life=>doorAmount(life,'gate')>0||!!rooms.get(life)?.moving.gate

// Reaching for the gate can still be cancelled. Release the bolt only
// once a leaf actually moves, preserving the household's inspection log.
function position(life,id,amount){
  life.doors[id]=amount
  if(id==='gate'&&amount>0)life.gateLatched=false
}

export function closesBehind(s,p){
  const caution=p.nature?.caution??50
  if(caution<=30)return false
  if(caution>=70)return true
  // React to an actual warning or a disturbance the household heard.
  // Never reveal an unknown visitor's traits or a hidden incident.
  const latest=s.cases?.[0]
  return !!(s.guest==='waiting'&&s.life?.warned||
    latest?.heard?.length&&latest.day>=s.day-1||s.weather?.id==='flood'&&rainfallAt(s)>.8)
}

function nearby(p){
  if(p.zone!=='hall'&&p.zone!=='yard')return
  const [x,y]=door[p.zone]
  if(Math.abs(p.x-x)<212&&Math.abs(p.y-y)<104)return 'front'
  if(p.zone==='hall')return
  if(Math.abs(p.x-ironEntry.x)<250&&Math.abs(p.y-ironEntry.y)<130)return 'gate'
  if(Math.abs(p.x-hayBarn.x)<250&&Math.abs(p.y-hayBarn.y)<130)return 'barn'
}

function canReach(p,id){
  if(p.absent||p.private||p.active||p.recovery||nearby(p)!==id)return false
  const [u,z]=doorLocal(p.zone,id,p.x,p.y)
  return Math.abs(u)<=doorWidth(id)+8&&Math.abs(z)<=doorStop(id,doorSide(p,id))+36
}
const blocked=(room,id)=>room.all.some(q=>inDoorSweep(q,id))
// The developer inspector may skip the walk, but never the occupied sweep.
export function setDoorPosition(life,id,value){
  const room=rooms.get(life)
  if(!room||!ids.includes(id)||room.moving[id]||blocked(room,id)||![0,1].includes(value))return false
  life.doors??={}
  position(life,id,value)
  return true
}
export function canOperateDoor(s,p,id){
  const room=rooms.get(s.life)
  return !!room&&!room.moving[id]&&!p.doorAction&&canReach(p,id)&&!blocked(room,id)
}

function launch(room,p,id,closing,approaching=false){
  if(p.jump)return false
  room.life.doors??={}
  const start=doorAmount(room.life,id)
  const action={id,closing,progress:0,height:doorHeight(id),target:doorHandle(p,id,start)}
  p.doorAction=action
  room.moving[id]={p,start,action,approaching}
  p.speed=0
  return true
}

export function closeDoor(s,p,id){
  if(!doorAmount(s.life,id)||!canOperateDoor(s,p,id))return false
  return launch(rooms.get(s.life),p,id,true)
}
export function openDoor(s,p,id){
  if(doorAmount(s.life,id)>=1||!canOperateDoor(s,p,id))return false
  return launch(rooms.get(s.life),p,id,false)
}

function settle(room,id,value){
  const {p,action}=room.moving[id]
  if(p.doorAction===action)delete p.doorAction
  delete room.moving[id]
  position(room.life,id,value)
}

// Called alongside the daily simulation, including after loading a save.
// Walking itself is stepped in smaller slices by the room motor below.
export function updateDoors(s,world){
  if(!s.life)return
  let room=rooms.get(s.life)
  if(!room||room.all!==world.all){
    room={s,life:s.life,all:world.all,moving:{},passing:new WeakMap()}
    rooms.set(s.life,room)
    for(const p of room.all){
      occupants.set(p,room)
      shareFooting(p,s.life)
    }
    for(const id of ids){
      const open=doorAmount(s.life,id)
      if(open>0||room.all.some(p=>inDoorSweep(p,id,true))){
        s.life.doors??={}
        position(s.life,id,1)
      }
    }
  }
  for(const id of ids){
    const move=room.moving[id]
    if(!move)continue
    if(!canReach(move.p,id)||move.p.bed){
      settle(room,id,blocked(room,id)||doorAmount(room.life,id)>.5?1:0)
    }
  }
}

function turn(room,p,dt,route){
  const action=p.doorAction
  const {id,closing}=action,move=room.moving[id]
  if(move?.p!==p){delete p.doorAction;return false}
  // A stop or a change of destination before the latch is lifted must
  // not operate the door. Once in motion, finish the swing safely.
  if(move.approaching&&action.progress<.2&&
    (!route.length||!approach(p,id,route,...doorLocal(p.zone,id,p.x,p.y)))){
    settle(room,id,move.start)
    room.passing.delete(p)
    return false
  }
  // Another traveller can step in during the reach. Release the door
  // immediately and allow that traveller to pass before trying again.
  if(closing&&blocked(room,id)){
    settle(room,id,1)
    return false
  }
  const t=action.progress=clamp(action.progress+dt/durations[id])
  const k=ease(clamp((t-.2)/.65))
  const opening=move.start+(Number(!closing)-move.start)*k
  position(room.life,id,opening)
  action.target=doorHandle(p,id,opening)
  // The arm follows the moving handle. Following it with the whole body
  // would turn the walker right around as a pulled door passes the hip.
  p.target=doorFacing(p,id)
  p.speed=0
  if(t>=1)settle(room,id,closing?0:1)
  return true
}

// A route alongside a door, to the registration desk or to the barn
// apron must not operate it. Test the next actual segment in sill axes.
function approach(p,id,route,u,z){
  if(id==='front'){
    const [x,y]=door[p.zone],goal=route.at(-1)
    return Math.hypot(goal[0]-x,goal[1]-y)<2
  }
  // The navigation lane can insert a corner just before the jamb.
  // Look through that corner to start braking before the swing radius.
  for(let i=0;i<Math.min(route.length,2);i++){
    const [x,y]=doorLocal(p.zone,id,...route[i])
    if(z*y<=0||Math.abs(y)<=1){
      const t=z===y?0:clamp(z/(z-y))
      return Math.abs(u+(x-u)*t)<=doorWidth(id)
    }
    if(Math.abs(y)>=Math.abs(z)||Math.abs(x)>doorWidth(id))break
    u=x;z=y
  }
  return false
}

function pass(room,p,route){
  const id=nearby(p),pending=room.passing.get(p)
  if(pending&&pending.id!==id)room.passing.delete(p)
  if(!id||p.private||p.absent||p.active||p.recovery)return Infinity
  const [u,z]=doorLocal(p.zone,id,p.x,p.y)
  const side=doorSide(p,id),distance=Math.abs(z),stop=doorStop(id,side)
  if(pending?.id===id&&side!==pending.side){
    if(distance<stop-3){
      // Only brake after clearing the sill and while actually moving
      // away. Reversing direction while crossing must stay possible.
      if(route.length&&closesBehind(room.s,p)&&side*doorLocal(p.zone,id,...route[0])[1]>distance)
        return stop-distance
      return Infinity
    }
    room.passing.delete(p)
    if(closesBehind(room.s,p)&&closeDoor(room.s,p,id))return 0
  }
  if(!route.length||Math.abs(u)>doorWidth(id)+6||!approach(p,id,route,u,z))return Infinity
  if(distance>stop){
    if(!room.moving[id]&&doorAmount(room.life,id)>=.95)return Infinity
    return Math.max(.5,distance-stop)
  }
  if(!room.passing.has(p))room.passing.set(p,{id,side})
  if(!room.moving[id]){
    if(doorAmount(room.life,id)>=.95)return Infinity
    launch(room,p,id,false,true)
  }
  return 0
}

// Both pocket doors close for privacy. Their normals face opposite ways.
export function bathInUse(p,wall,plan=occupants.get(p)?.life.plan){
  const user=wall===primaryPassage?plan?.primary:wall===bathroomPassage?plan?.indoor:null
  return !!user&&user.id!==p.id
}

function enteringBath(p,[x,y],wall){
  const [along,out]=wall.local(p.x,feet(p))
  const side=wall===primaryPassage?-1:1
  if(Math.abs(along)>=wall.width/2||side*out<0||side*out>62)return false
  return side*wall.local(x,feet({x,y,zone:p.zone}))[1]<=0
}

// Keep the remaining goal and arrival callback intact while the hand
// works. Return the braking distance in unprojected walking units.
export function doorTravel(p,route,dt){
  const room=occupants.get(p)
  if(!room)return Infinity
  // A floor click or held movement key must respect the same occupied
  // bathroom as the action menu. Keep the route and let residents leave.
  if(p.zone==='hall'&&route.length){
    const plan=room.life.plan
    if(bathInUse(p,primaryPassage,plan)&&enteringBath(p,route[0],primaryPassage)||
       bathInUse(p,bathroomPassage,plan)&&enteringBath(p,route[0],bathroomPassage)){
      p.speed=0
      return 0
    }
  }
  if(p.doorAction&&turn(room,p,dt,route))return 0
  const limit=pass(room,p,route)
  if(!limit)p.speed=0
  return limit
}
