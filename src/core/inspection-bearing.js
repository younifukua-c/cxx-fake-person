import {actorScale,angle,depth} from './gait.js'
import {feet,walkY} from './walk-plane.js'
import {areas,atGate,onEstate,samePlace} from './grounds.js'
import {level,porch,walkingArea} from './room.js'
import {mainPassage,sparePassage} from './bedroom-passages.js'
import {hearth} from './hearth.js'
import {conversationRange,present} from './recollections.js'
import {sightRange} from './senses.js'

// Feet stay planted as the pelvis settles onto a chair. Measure the bearing
// to the seated torso, but still use the feet for the walkable area.
function position(p){
  const [x,y]=onEstate(p.zone,p.x,feet(p))
  const setback=p.seatContact?.setback && p.gait?.seat && p.height
    ? p.seatContact.setback*p.gait.seat*actorScale(p) : 0
  if(!setback)return [x,y]
  return [x-setback*Math.cos(p.heading),y-depth*setback*Math.sin(p.heading)]
}

function crossesPartition(a,b,wall){
  const [u,v]=wall.local(...a),[s,t]=wall.local(...b)
  if(v*t>=0)return false
  const hit=u+(s-u)*v/(v-t)
  return hit>=-wall.center&&hit<=wall.length-wall.center&&Math.abs(hit)>wall.width/2
}

function crossesHearth([ax,ay],[bx,by]){
  const [x,y,r,s]=hearth.wall
  const side=(u,v)=>(r-x)*(v-y)-(s-y)*(u-x)
  const a=side(ax,ay),b=side(bx,by)
  if(a*b>=0)return false
  const hit=ax+(bx-ax)*a/(a-b)
  // The west end is the bedroom entrance. Its two jambs are checked
  // separately by crossesPartition, alongside the second bedroom.
  return hit>=mainPassage.x&&hit<=r
}

function throughWall(a,b){
  return crossesHearth(a,b)||crossesPartition(a,b,mainPassage)||crossesPartition(a,b,sparePassage)
}

// A drag follows one continuous arc. Check the chord as well as the line
// towards the subject so a pointer jump cannot skip a chair or a corner.
function sweep(area,viewer,goal,center,distance,bearing,direction){
  const [u,v]=onEstate(viewer.zone,0,0)
  const steps=Math.max(24,Math.ceil(Math.PI*distance/14))
  let previous=[viewer.x,viewer.y]
  function advance(offset){
    const heading=bearing-direction*offset
    const x=center[0]+Math.cos(heading)*distance
    const y=center[1]+Math.sin(heading)*distance*depth
    const point=[x-u,walkY(x-u,y-v,viewer.zone)]
    if(!area.clear(previous,point)||!area.clear(point,goal))return false
    if((viewer.zone||'hall')==='hall'&&throughWall([x,y],center))return false
    previous=point
    return true
  }
  for(let i=1;i<=steps;i++){
    if(advance(Math.PI*i/steps))continue
    // Refine the last safe step so a moving target does not drag the
    // camera by a whole sample at once as a wall enters the arc.
    let lo=Math.PI*(i-1)/steps,hi=Math.PI*i/steps
    while(hi-lo>.002){
      const mid=(lo+hi)/2
      if(advance(mid))lo=mid
      else hi=mid
    }
    return lo===0?0:direction*lo
  }
  return direction*Math.PI
}

// yaw is the real observer in the subject's local frame (+Z faces forward).
// min and max are drag offsets from that bearing, never absolute angles.
export function inspectionBearing(viewer,subject){
  const result={yaw:0,min:0,max:0,visible:false,distance:0}
  if(!present(viewer)||!present(subject)||viewer===subject||subject.visibility<.42)return result
  const a=position(viewer),b=position(subject)
  const dx=a[0]-b[0],dz=(a[1]-b[1])/depth
  const distance=Math.hypot(dx,dz),bearing=Math.atan2(dz,dx)
  if(!(distance>0))return result
  result.distance=distance
  result.yaw=angle((subject.heading??0)-bearing)
  // The unregistered side of the gate has its own navigation polygon.
  // The keeper can look through the bars, never slide onto that polygon.
  const from=[viewer.x,viewer.y],to=[subject.x,subject.y]
  if(subject.zone==='outside'){
    result.visible=atGate(viewer)&&areas.outside.walkable(to)
    return result
  }
  if(!samePlace(viewer,subject)||distance>sightRange(viewer))return result
  const floor=areas[viewer.zone||'hall']
  if(!floor||floor===level&&throughWall(a,b))return result
  // The single-night porch has no zone field. Its visiting strip overlaps
  // the hall's floor plan, but the closed door still separates the actors.
  if(!subject.zone&&!subject.memory?.state?.admitted&&porch.walkable(to)){
    result.visible=distance<=conversationRange
    return result
  }
  const area=walkingArea(floor,viewer)
  const clear=area.clear(from,to)
  // Nearby people can see one another over the dining table or worktop.
  // A blocked foot path grants no extra angles around that obstruction.
  result.visible=clear||floor===level&&distance<=conversationRange
  if(!clear||viewer.seatContact||distance>conversationRange)return result
  result.min=sweep(area,viewer,to,b,distance,bearing,-1)
  result.max=sweep(area,viewer,to,b,distance,bearing,1)
  return result
}
