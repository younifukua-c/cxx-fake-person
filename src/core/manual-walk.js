import {depth} from './gait.js'
import {walkingArea} from './room.js'
import {areas,door,enterZone} from './grounds.js'
import {hurry} from './exertion.js'
import {endTalk} from './small-talk.js'
import {loftFloor} from './barn-ladder.js'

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
  function along(u,v){
    const length=Math.hypot(u,v)
    const to=d=>[p.x+d*u/length,p.y+d*v*depth/length]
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
  if(goal||!x||!z)return goal
  const a=along(x,0),b=along(0,z)
  return a&&(!b||gap(p,a)>=gap(p,b))?a:b
}

// Only pointing through the door engages the sill. Walking across the
// porch must never change zones, and a person in the doorway blocks entry.
function crossing(p,z){
  const target=p.zone==='yard'?'hall':'yard'
  if(!z||Math.sign(z)!==(target==='hall'?-1:1))return
  const [x,y]=door[p.zone]
  const forward=(y-p.y)/depth*z
  if(Math.abs(x-p.x)<56&&forward>=-35&&forward<=115)return target
}

export function manualWalk(world,run){
  const actor=world.player,p=actor.person
  endTalk(world,p)
  if(p.walking||p.seatGoal)actor.stop()
  let own=null,previous='',long=false,wall=null
  function stop(){
    // A click or scripted action may have taken ownership in the same
    // frame. Releasing a key must not cancel the new destination.
    if(own&&p.goal===own&&!p.active)actor.stop()
    own=null
    previous=''
    wall=null
  }
  function steer(x,z,shift){
    if(p.goal&&p.goal!==own||p.active||p.recovery||p.private||p.transfer||p.cupMotion||p.serving)return false
    if(!x&&!z){stop();return true}
    const direction=x+':'+z
    if(wall&&wall.direction===direction&&wall.zone===p.zone&&wall.x===p.x&&wall.y===p.y)return true
    wall=null
    const dest=crossing(p,z)
    if(dest&&gap(p,door[p.zone])<=2){
      stop()
      if(!enterZone(world,actor,dest))return true
    }
    if(previous!==direction||!own||!p.walking||long&&gap(p,own)<extendAt){
      const point=crossing(p,z)?door[p.zone]:ahead(p,x,z)
      if(!point){
        stop()
        wall={direction,zone:p.zone,x:p.x,y:p.y}
        return true
      }
      long=gap(p,point)>=lead-1
      own=actor.go(point)
      previous=direction
    }
    if(!shift||p.holding)p.running=false
    else if(!p.running)hurry(run,p)
    return true
  }
  return {steer,stop}
}
