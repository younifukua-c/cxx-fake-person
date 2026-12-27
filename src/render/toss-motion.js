import {flightOf} from '../core/hand-state.js'
import {onEstate} from '../core/property-space.js'
import {grade} from './estate-grade.js'
import {depth,vertical,v} from './estate-craft.js'
import {lastRelease} from './plant-grip.js'

// Each model first resolves its own resting transform, including the local
// ground and pivot. Only the release point is fixed for the duration.
const origins=new WeakMap()
// Gravity for the shared estate scale of about 125 world units per metre.
export const throwGravity=1225
function release(scene,flight){
  const {start,id,height}=flight
  const [x,y]=onEstate(start.zone,start.x,start.y)
  const floor=grade(x,y,start.zone)
  const fallback=v(x,floor+height,(y+vertical*floor)/depth)
  const palm=lastRelease(scene,id)
  return palm&&palm.distanceTo(fallback)<160?palm:fallback
}
export function flightPoint(scene,flight,position,t){
  if(!origins.has(flight))origins.set(flight,release(scene,flight))
  const duration=flight.travel??flight.duration
  position.lerp(origins.get(flight),1-t)
  position.y+=.5*throwGravity*duration*duration*t*(1-t)
}
export function animateLanding(scene,root,item){
  const flight=flightOf(item)
  if(!flight)return
  const t=flight.elapsed/flight.duration
  flightPoint(scene,flight,root.position,t)
  root.rotation.y+=Math.PI*(1-t)
}
