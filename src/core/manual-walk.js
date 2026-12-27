import {depth} from './gait.js'
import {walkingArea} from './room.js'
import {areas,door,enterZone} from './grounds.js'
import {hurry} from './exertion.js'
import {endTalk} from './small-talk.js'
import {loftFloor} from './barn-ladder.js'
import {feet,walkY} from './walk-plane.js'
import {doorLocal,porchEntry} from './door-space.js'
import {approachPassage} from './passage-stride.js'
import {aisleStep} from './aisle-step.js'

// The motor brakes on approach. Extend a clear run before that braking
// distance, instead of re-issuing a new route every frame.
const lead=365,extendAt=205
const gap=(p,[x,y])=>Math.hypot(x-p.x,(y-p.y)/depth)

// A mouse command may go around furniture. A key only asks to move along
// a bearing. Clip the ray at its first obstruction, even if it ends on the
// far side of a narrow trunk. Try a free axis on a diagonal into a wall.
function ahead(p,x,z){
  const area=p.onLoft?loftFloor:walkingArea(areas[p.zone],p)
  const start=[p.x,p.y]
  const doorway=p.zone==='hall'&&approachPassage(p,area,x,z)
  if(doorway)return doorway
  const foot=feet(p)
  function along(u,v){
    const length=Math.hypot(u,v)
    function to(d){
      const px=p.x+d*u/length
      return [px,walkY(px,foot+d*v*depth/length,p.zone)]
    }
    const end=to(lead)
    if(area.clear(start,end))return end
    let lo=0,hi=lead
    while(hi-lo>.25){
      const mid=(hi+lo)/2
      if(area.clear(start,to(mid)))lo=mid
      else hi=mid
    }
    return lo>1?to(lo):null
  }
  const goal=along(x,z)
  if(p.zone==='hall')return aisleStep(p,area,x,z,goal)
  if(goal)return goal
  if(!x||!z)return null
  const a=along(x,0),b=along(0,z)
  return a&&(!b||gap(p,a)>=gap(p,b))?a:b
}

// Only pointing through the door engages the sill. Walking across the
// porch must never change zones, and a person in the doorway blocks entry.
function crossing(p,x,z){
  const target=p.zone==='yard'?'hall':'yard'
  const side=target==='hall'?-1:1
  const [u,v]=doorLocal(p.zone,'front',p.x,p.y)
  const dot=x*Math.sin(porchEntry.yaw)+z*Math.cos(porchEntry.yaw)
  if(side*dot>.59&&Math.abs(u)<porchEntry.half&&side*v<=35&&side*v>=-115)return target
}

export function manualWalk(world,run){
  const actor=world.player,p=actor.person
  endTalk(world,p)
  if(p.walking||p.seatGoal)actor.stop()
  let own=null,previous='',renewAt=0,wall=null
  let pressing=false,winded=false
  function stop(){
    // A click or scripted action may have taken ownership in the same
    // frame. Releasing a key must not cancel the new destination.
    if(own&&p.goal===own&&!p.active)actor.stop()
    own=null
    previous=''
    wall=null
    pressing=winded=false
  }
  function steer(x,z,shift=false,jog=false){
    if(p.goal&&p.goal!==own||p.active||p.recovery||p.private||p.transfer||p.cupMotion||p.serving)return false
    if(!x&&!z){stop();return true}
    // Don't alternate between walking and running whenever recovery
    // restores a fraction of energy during the same uninterrupted hold.
    if(pressing&&p.walking&&!p.running)winded=true
    const size=Math.hypot(x,z)
    x/=size
    z/=size
    const direction=x+':'+z
    if(wall&&wall.direction===direction&&wall.zone===p.zone&&wall.x===p.x&&wall.y===p.y)return true
    wall=null
    const dest=crossing(p,x,z)
    if(dest&&gap(p,door[p.zone])<=2){
      stop()
      if(!enterZone(world,actor,dest))return true
    }
    if(previous!==direction||!own||!p.walking||renewAt&&gap(p,own)<renewAt){
      const point=crossing(p,x,z)?door[p.zone]:ahead(p,x,z)
      if(!point){
        stop()
        wall={direction,zone:p.zone,x:p.x,y:p.y}
        return true
      }
      const reach=gap(p,point)
      renewAt=reach>=lead-1?extendAt:p.zone==='hall'&&reach>65&&!dest?Math.min(54,reach*.58):0
      own=actor.go(point)
      previous=direction
    }
    pressing=(shift||jog)&&!p.holding
    if(!pressing)winded=false
    if(!pressing||winded)p.running=p.sprinting=false
    else if(!p.running||!!p.sprinting!==shift)winded=!hurry(run,p,shift)
    return true
  }
  return {steer,stop}
}
