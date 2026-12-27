import {handsBusy} from './drinking.js'
import {doorLocal,doorWidth} from './door-space.js'
import {doorAmount} from './doorways.js'
import {areas,samePlace} from './grounds.js'
import {inspectionBearing} from './inspection-bearing.js'
import {porch,walkingArea} from './room.js'
import {belongings,pocketContents,searchPocket} from './search.js'

// The gate view and the one-night porch can show a person through a
// locked entrance. Neither is a route for a physical exchange.
export function acrossEntrance(person){
  return person.zone==='outside'||!person.zone&&!person.memory?.state.admitted&&
    !!person.profile.visits?.length&&porch.walkable([person.x,person.y])
}

// The path planner permits future travel through doors that will open
// when approached. The current state of a door governs a handoff.
function closedDoor(viewer,person,life){
  if(viewer.zone!=='yard')return false
  for(const id of ['barn','gate']){
    const [x,z]=doorLocal('yard',id,viewer.x,viewer.y)
    const [u,v]=doorLocal('yard',id,person.x,person.y)
    if(z*v>0||Math.abs(z-v)<.001)continue
    const crossing=x+(u-x)*z/(z-v)
    if(Math.abs(crossing)<=doorWidth(id)&&doorAmount(life,id)<.95)return true
  }
  return false
}

const transferReach=159
// A physical exchange outlasts the opening reply. Keep only the existing
// conversation alive, without calling attend again or restarting a task.
export function holdExchange(viewer,person){
  if(person.focus===viewer&&person.attention>0)person.attention=Math.max(3,person.attention)
}
export const handsUnavailable=p=>handsBusy(p)||p.exchange||p.reserved||p.recovery||p.rising||p.active?.homeReach||p.doorAction||
  p.active?.treePick||p.active?.treeClimb||p.gesture==='write'||p.gesture==='use'
export function handoffBlock(viewer,person,sight=inspectionBearing(viewer,person),life){
  if(!sight.visible||!samePlace(viewer,person)||acrossEntrance(person)||sight.distance>transferReach||
    closedDoor(viewer,person,life))return 'reach'
  const floor=areas[viewer.zone||'hall']
  if(!floor||!walkingArea(floor,viewer).clear([viewer.x,viewer.y],[person.x,person.y]))return 'reach'
  if(handsUnavailable(viewer)||handsUnavailable(person))return 'busyHands'
}

// Showing the glass does not involve handing the phone over, or granting
// access to anything else in the same pocket.
export function visiblePhone(person,part){
  const kit=belongings(person.profile,part)
  for(const [l,t,r,b] of kit?.areas??[]){
    const item=pocketContents(person,part,(l+r)/2,(t+b)/2)
    if(item?.id==='phone')return item
  }
}

// All state here is temporary. Only taking an actual object can change
// testimony. A drag, a pocket preview and an abandoned search cannot.
export function pocketSearch(person,part,permitted){
  const kit=belongings(person.profile,part)
  if(!kit)return
  let selected,zip=part==='pack'?0:1
  return {
    kit,get zip(){return zip},get selected(){return selected},
    slide(progress){
      if(part!=='pack'||!permitted()||!Number.isFinite(progress))return
      zip=Math.min(1,Math.max(0,progress))
      if(zip<1)selected=undefined
    },
    open(x,y){
      if(zip<1||!permitted())return
      const item=pocketContents(person,part,x,y)
      const pocket=kit.areas.findIndex(([l,t,r,b])=>x>=l&&y>=t&&x<=r&&y<=b)
      selected=item?.topic?{x,y,pocket,tile:item.tile,id:item.id}:undefined
      return selected?'takeOut':item?.id??'nothing'
    },
    take(){
      if(!selected||!permitted())return
      const {x,y}=selected
      selected=undefined
      return searchPocket(person,part,x,y)
    }
  }
}
