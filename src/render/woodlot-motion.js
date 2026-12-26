import {riverX} from '../core/valley-space.js'
import {groundDepth} from '../core/terrain.js'
import * as T from '/three/three.module.js'
import {actorScale,depth,smooth} from '../core/gait.js'

export const blockCenter=[riverX(2180),1250]
export const cutHeight=93,handleLength=53,axeEdge=18
const {cos,sin}=Math

// Common shaft frame for both palms, the axe, and the three separations.
// Local X points away from the worker, with Y measured from the yard plane.
export function woodlotGrip(progress){
  const phase=T.MathUtils.clamp(progress??0,0,1)*3
  const stroke=Math.min(2,Math.floor(phase)),u=phase-stroke
  const raise=smooth(.055,.52,u)
  const hit=smooth(.53,.73,u)
  const lift=raise*(1-hit)
  const recoil=sin(Math.PI*smooth(.73,.89,u))
  const angle=-.39+1.62*lift+.082*recoil
  const arc=17*sin(lift*Math.PI)
  const x=-handleLength*cos(.39)+axeEdge*sin(.39)-4*lift+arc
  const y=cutHeight-5+handleLength*sin(.39)+axeEdge*cos(.39)+75*lift+3*recoil
  const z=[0,12,-12][stroke]
  const from=[0,0,12][stroke]
  const across=from+(z-from)*smooth(.14,.5,u)
  const split=[2,0,1].map(n=>smooth(n+.71,n+.86,phase))
  return {x,y,z:across,angle,lift,split,stroke,u}
}

// For a standing tree the strike is aimed into the bark on the near side.
// Both hands and the metal edge use this one frame, including off-axis stances.
function fieldPose(person,progress,tree){
  const stroke=woodlotGrip(progress),scale=actorScale(person)
  const dx=tree.x-person.x,dz=groundDepth(tree)-groundDepth(person)
  const yaw=Math.atan2(dz,dx),c=cos(yaw),s=sin(yaw)
  // The second and third blows spread across the same notch. They must
  // still strike bark on a young, narrow stem, even on a sloping bank.
  const radius=tree.radius??15
  const lateral=stroke.z*Math.min(1,radius*.55/12)
  const reach=Math.hypot(dx,dz)-Math.sqrt(radius*radius-lateral*lateral)
  const forward=reach+stroke.x-8*stroke.lift
  const right=[forward*c-lateral*s,stroke.y,forward*s+lateral*c]
  const axis=[c*cos(stroke.angle),sin(stroke.angle),s*cos(stroke.angle)]
  const left=right.map((v,i)=>v+axis[i]*(14+stroke.lift*6))
  return {...stroke,chore:'split',right,left,axis,scale,yaw,drop:0,lean:.31-.24*stroke.lift}
}

export function splitPose(person,progress){
  if(person.active?.tree)return fieldPose(person,progress,person.active.tree)
  const frame=woodlotGrip(progress)
  const scale=actorScale(person)
  const bend=1-frame.lift
  const lean=.15+.33*bend
  // Larger bodies sit farther back and lower to maintain the same cut height.
  const drop=Math.max(0,972*scale-(frame.y+39-22*frame.lift))
  const dx=blockCenter[0]-person.x+frame.x
  const dz=(blockCenter[1]-person.y)/depth+frame.z
  const slide=13+4*frame.lift
  const axis=[cos(frame.angle),sin(frame.angle),0]
  return {...frame,chore:'split',scale,lean,drop,axis,right:[dx,frame.y,dz],
    left:[dx+slide*axis[0],frame.y+slide*axis[1],dz]}
}
