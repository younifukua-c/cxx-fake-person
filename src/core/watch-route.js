import {approachPoint} from './inspection-meeting.js'
import {areas,door,enterZone,onEstate,samePlace} from './grounds.js'
import {walkingArea} from './room.js'
import {feet} from './walk-plane.js'
import {depth} from './country-space.js'
import {present} from './recollections.js'
import {sightRange} from './senses.js'

const gap=(a,b)=>Math.hypot(a[0]-b[0],(a[1]-b[1])/depth)
const at=p=>onEstate(p.zone,p.x,feet(p))
const nearDoor=p=>door[p.zone]&&gap([p.x,p.y],door[p.zone])<260

// A look never books a meeting. Only a tap on the person issues a follow
// order. A floor tap, a new walking goal or leaving the lens cancels it.
export function watchRoute(world,subject){
  const actor=world.player,p=actor.person
  let goal,following=false,crossing,hiddenSince,lastSeen,checkAt=0,gaze,original
  function releaseGaze(){
    if(gaze!==undefined&&p.gaze===gaze)p.gaze=original
    gaze=undefined
  }
  function cancel(){
    if(goal&&p.goal===goal&&!p.active)actor.stop()
    following=false
    goal=crossing=undefined
  }
  function stop(){cancel();releaseGaze()}
  function headTo(zone,point){
    if(!door[zone]||!door[p.zone])return
    if(zone!==p.zone){
      crossing={zone,point}
      point=door[p.zone]
    }
    if(!point||p.walking&&p.goal&&gap(point,p.goal)<36)return
    goal=actor.go(point)
  }
  function walk(zone,point){
    if(!door[zone]||!door[p.zone])return
    const area=walkingArea(areas[zone],p)
    const target=area.walkable(point)?point:area.nearest(point)
    if(!target||gap(point,target)>60)return
    cancel()
    headTo(zone,target)
  }
  function follow(){
    const start=!following
    cancel()
    if(!start||hiddenSince!=null||!door[subject.zone]||!samePlace(p,subject)||p.active||p.transfer||p.recovery)return
    // Merely opening the lens preserves a previous walk. An explicit tap
    // replaces it, just like pointing at another destination on the floor.
    if(p.walking||p.seatGoal)actor.stop()
    following=true
    checkAt=0
  }
  function step(t,visible,canWalk=true){
    if(!present(p)||!present(subject))return 'lost'
    const a=at(p),b=at(subject),distance=gap(a,b)
    if(visible){
      lastSeen={zone:subject.zone,atDoor:nearDoor(subject)}
      hiddenSince=undefined
      if(gaze===undefined||p.gaze!==gaze)original=p.gaze
      gaze=p.gaze=Math.atan2((b[1]-a[1])/depth,b[0]-a[0])
    }else{
      releaseGaze()
      hiddenSince??=t
      // A disappearing traveller can only lead us through the last known
      // threshold. Never route to unseen coordinates beyond a wall.
      if(!lastSeen||distance>sightRange(p)+100||t-hiddenSince>(lastSeen.atDoor?7:4))return 'lost'
    }
    if(!canWalk||p.active||p.recovery||p.transfer||(p.goal||p.walking)&&p.goal!==goal)cancel()
    // A resident can turn back before we reach the threshold. Discard
    // only the follow order's stale crossing, never a floor tap.
    if(following&&crossing&&visible&&samePlace(p,subject)){
      if(goal&&p.goal===goal)actor.stop()
      goal=crossing=undefined
      checkAt=0
    }
    if(crossing&&p.zone!==crossing.zone&&nearDoor(p)&&gap([p.x,p.y],door[p.zone])<=2){
      if(enterZone(world,actor,crossing.zone)){
        const {point}=crossing
        crossing=goal=undefined
        if(point)headTo(p.zone,point)
      }
    }
    if(following&&!crossing&&!p.doorAction&&!p.yielding&&t>=checkAt){
      checkAt=t+.35
      if(visible&&samePlace(p,subject)){
        if(distance>150)headTo(p.zone,approachPoint(subject,p,world.all))
        else if(goal&&p.goal===goal&&distance<100){actor.stop();goal=undefined}
      }else if(lastSeen.atDoor&&lastSeen.zone===p.zone&&door[subject.zone]&&p.zone!==subject.zone){
        headTo(subject.zone)
      }
    }
    return visible?'visible':'hidden'
  }
  return {walk,follow,step,stop,get following(){return following}}
}
