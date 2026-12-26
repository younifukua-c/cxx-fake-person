import * as T from '/three/three.module.js'
import {actorScale,angle,depth,smooth} from '../core/gait.js'
import {counterHeight,kitchenLayout} from '../core/kitchen-layout.js'
import {feet} from '../core/walk-plane.js'
import {vertical} from './actor-contacts.js'
import {origin,reach} from './arm-reach.js'

const v=(...xyz)=>new T.Vector3(...xyz)
const up=v(0,1,0),shaft=v(0,0,1),lateral=v(1,0,0)
const {cos,sin}=Math
// A wide chef's blade keeps the knuckles above the heel of the knife.
export const knifeEdge=40
const cuttingRate=11,stirringRate=4.1

// The unconstrained swing supplies the elbow plane before the tool meets
// the board or the pot. Workers without a utensil keep the same arm swing.
export function workingArm(motion,t,sign){
  const cutting=motion==='cut',stirring=motion==='stir'
  const stroke=sign<0?sin(t*(cutting?cuttingRate:stirringRate)):0
  return {
    shoulder:-.61+stroke*(stirring?.15:.11),
    flex:.66+stroke*(cutting?.34:.14),
    inward:.13+(sign>0?0:stirring?.36*cos(t*stirringRate):.1*sin(t*3))
  }
}

// The block has a floor anchor. The pot has a countertop anchor. Undo
// the same projection as estate-kitchen and the moving tableware pass.
const [x,y]=kitchenLayout.prep
const counterYaw=1.52,boardYaw=counterYaw-.09
const board=v(x,counterHeight,y/depth).add(v(3,3,1).applyAxisAngle(up,counterYaw))
const [px,py]=kitchenLayout.pot
const pot=v(px,counterHeight,(py+vertical*counterHeight)/depth)
const onBoard=(...xyz)=>v(...xyz).applyAxisAngle(up,boardYaw).add(board)

function chopping(t,scale){
  const rise=.5+.5*sin(t*cuttingRate)
  const handle=onBoard(6+.85*sin(2*t),knifeEdge*scale+10*rise,14+1.6*rise)
  const pose=new T.Quaternion().setFromAxisAngle(up,boardYaw+Math.PI+.24)
  return {handle,pose,roll:1.18,pitch:-.78,rest:onBoard(-15,10,11)}
}

function stirring(t,scale){
  const angle=t*stirringRate
  const scoop=v(3.4*cos(angle),17.4+.4*sin(2*angle),1.6+2.4*sin(angle)).add(pot)
  const z=v(.26,.75,.61).normalize()
  const x=up.clone().cross(z).normalize()
  const y=z.clone().cross(x)
  const pose=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
  const handle=scoop.sub(v(0,19,-144).applyQuaternion(pose).multiplyScalar(scale))
  return {handle,pose,roll:-3.03,pitch:.51,rest:v(-29,13,39).add(pot)}
}

// Place the wrist relative to the handle. The shaft stays rigid inside
// the fist while the elbow and shoulder follow the working point.
export function worktopPose(rig,p,t){
  const {root,spine,head,knife,ladle,limbs:[right,left]}=rig
  const cut=knife.visible,tool=cut?knife:ladle
  const [sx,sy]=cut?kitchenLayout.cut:kitchenLayout.stir
  if(p.zone!=='hall'||p.walking||Math.hypot(p.x-sx,(p.y-sy)/depth)>24)return false
  const scale=actorScale(p)
  const {handle,pose,roll,pitch,rest}=cut?chopping(t,scale):stirring(t,scale)
  // Let the blade clear the block and the ladle pass over the lip while
  // the cook finishes turning into the station.
  const turning=Math.abs(angle(p.heading-p.target))
  handle.y+=cut?18*smooth(.36,.96,turning):19*smooth(.07,.25,turning)
  const base=v(p.x,0,feet(p)/depth)
  const width=root.scale.x
  const side=v(sin(p.heading),0,-cos(p.heading))
  const world=point=>{
    point.sub(base).divideScalar(scale)
    point.addScaledVector(side,(1/width-1)*point.dot(side))
    return root.parent.localToWorld(point)
  }
  const turn=cut?.2:.41
  spine.rotation.y+=turn
  head.rotation.y-=turn*.8
  spine.rotation.x+=cut?.03:.24
  root.scale.x=1
  root.updateWorldMatrix(true,true)
  const grip=pose.clone().multiply(new T.Quaternion().setFromAxisAngle(shaft,roll))
    .multiply(new T.Quaternion().setFromAxisAngle(lateral,pitch))
  const frame=root.parent.getWorldQuaternion(new T.Quaternion()).multiply(grip)
  const wrist=world(handle).sub(tool.position.clone().applyQuaternion(frame))
  reach(right,wrist,origin)
  const inv=right.elbow.getWorldQuaternion(new T.Quaternion()).invert()
  right.hand.quaternion.copy(inv).multiply(frame)
  tool.quaternion.copy(grip).invert().multiply(pose)
  reach(left,world(rest))
  root.scale.x=width
  root.updateWorldMatrix(true,true)
  return true
}
