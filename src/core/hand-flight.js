import {depth} from './country-space.js'
import {areas} from './grounds.js'
import {feet,walkY} from './walk-plane.js'
import {throughWall} from './room-sight.js'
import {walkingArea} from './room.js'
import {flightOf,recordFlight} from './hand-state.js'

// Only the landing is persistent. Reloading during a toss never gives
// a second copy to the thrower or replays the release.
const flights=new WeakMap()

function range(p,held){
  const light=held.kind==='leaf'||held.kind==='plant'
  const bulky=['feed','cleaner','axe','gear','supply'].includes(held.kind)
  const reach=bulky?178:light?250:310
  return reach*(.8+.004*(p.nature?.strength??50))
}
export function clearThrow(p,held,target){
  const area=areas[p.zone]
  if(!area||!held||target?.zone!==p.zone||target.height||!Number.isFinite(target.x+target.y))return false
  const a=[p.x,p.y],b=[target.x,target.y]
  const distance=Math.hypot(p.x-target.x,(feet(p)-feet(target))/depth)
  if(distance<36||distance>range(p,held)||!area.walkable(a)||!area.walkable(b)||!area.clear(a,b))return false
  return p.zone!=='hall'||!throughWall([p.x,feet(p)],[target.x,feet(target)])
}

export function throwStand(p,held,target){
  if(!held||!areas[p.zone]||target?.zone!==p.zone||target.height||!Number.isFinite(target.x+target.y))return
  if(clearThrow(p,held,target))return [p.x,p.y]
  const lanes=walkingArea(areas[p.zone],p)
  const base=Math.atan2((feet(p)-feet(target))/depth,p.x-target.x)
  // Stop on the near side. Do not walk all the way onto the landing.
  for(const factor of [.89,.61,.36]){
    const r=range(p,held)*factor
    for(let step=0;step<12;step++){
      const angle=base+(step%2?-1:1)*Math.ceil(step/2)*Math.PI/6
      const x=target.x+r*Math.cos(angle)
      const y=walkY(x,feet(target)+depth*r*Math.sin(angle),p.zone)
      if(lanes.walkable([x,y])&&clearThrow({x,y,zone:p.zone,nature:p.nature},held,target))return [x,y]
    }
  }
}

export function launch(life,p,held,item,target){
  const start={zone:p.zone,x:p.x,y:feet(p)}
  const d=Math.hypot(p.x-target.x,(feet(p)-feet(target))/depth)
  const duration=.47+d/1000
  const launchHeight=(p.height||214)*.58
  if(held.kind==='leaf'&&p.zone==='yard'){
    item.flight={at:life.litter.elapsed,duration:duration*1.6,x:start.x,y:start.y,h:launchHeight,phase:p.heading}
    return
  }
  const pending=flights.get(life)??new Set()
  flights.set(life,pending)
  pending.add(item)
  recordFlight(item,{start,height:launchHeight,duration,elapsed:0,kind:held.kind,id:held.id})
}

export function advanceFlights(life,dt){
  const pending=flights.get(life)
  if(!pending)return
  for(const item of pending){
    const entry=flightOf(item)
    entry.elapsed+=dt
    if(entry.elapsed>=entry.duration){
      pending.delete(item)
      recordFlight(item,null)
    }
  }
  if(!pending.size)flights.delete(life)
}
