import {depth} from '../core/country-space.js'

// Keep the moving grips with the rendered household, out of saved game
// data. Pointer input can read these projections without loading Three.
const grips=new WeakMap()
const bathScreens=new WeakMap()
export const pocketGrip={inset:6,height:114,out:5.5}
const raise=pocketGrip.height*Math.sqrt(1-depth*depth)
export const doorPositions=person=>grips.get(person)
export const bathScreen=person=>bathScreens.get(person)

// A recessed pull may be behind the return of the jamb long before its
// leaf reaches the end of the track. Test its ray at the front of the trim.
export function projectGrip(points,passage,along,out,trim){
  const edge=along-(trim-out)*Math.tan(passage.angle)
  if(Math.max(Math.abs(along),Math.abs(edge))>=passage.width/2)return
  const [x,y]=passage.point(along,out)
  points.push([x,y-raise])
}

export function recordGrips(people,id,positions){
  const observer=people.find(p=>p.id==='zhou')
  if(!observer)return
  if(!grips.has(observer))grips.set(observer,new Map())
  const map=grips.get(observer)
  if(positions.length)map.set(id,positions)
  else map.delete(id)
  return observer
}

export function recordBathroom(people,positions,screen){
  const observer=recordGrips(people,'indoor',positions)
  if(!observer)return
  if(screen)bathScreens.set(observer,screen)
  else bathScreens.delete(observer)
}
