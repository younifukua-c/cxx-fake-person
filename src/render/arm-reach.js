import * as T from '/three/three.module.js'
import {depth} from '../core/gait.js'
import {palm,grip,vertical} from './actor-contacts.js'

const {clamp}=T.MathUtils
const v=(...xyz)=>new T.Vector3(...xyz)
export const origin=node=>v().setFromMatrixPosition(node.matrixWorld)
export const socket=hand=>v(...palm).applyMatrix4(hand.matrixWorld)
const view=v(0,depth,vertical)

// Rotate the two existing bones in their parents' frames. The old elbow
// chooses the bend plane, so a transfer cannot flip the arm at full reach.
function aim(bone,from,to){
  const inv=bone.parent.getWorldQuaternion(new T.Quaternion()).invert()
  const turn=new T.Quaternion().setFromUnitVectors(
    from.normalize().applyQuaternion(inv),to.normalize().applyQuaternion(inv))
  bone.quaternion.premultiply(turn)
  bone.updateWorldMatrix(false,true)
}

export function reach({arm,elbow,hand},target,end=socket){
  const shoulder=origin(arm),joint=origin(elbow),tip=end(hand)
  const a=joint.distanceTo(shoulder),b=tip.distanceTo(joint)
  const axis=target.clone().sub(shoulder)
  const limit=a+b-3
  // Keep the projected contact while there is still room along the view
  // ray. An unreachable point must never lengthen the forearm.
  const z=axis.dot(view)
  const available=Math.sqrt(Math.max(0,limit*limit-axis.lengthSq()+z*z))
  axis.addScaledVector(view,clamp(z,-available,available)-z)
  const d=clamp(axis.length(),Math.abs(a-b)+2,limit)
  axis.normalize()
  const along=(d*d+a*a-b*b)/(2*d)
  const bend=joint.clone().sub(shoulder).projectOnPlane(axis).normalize()
  const next=bend.multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along)
  aim(arm,joint.sub(shoulder),next.clone())
  aim(elbow,end(hand).sub(origin(elbow)),axis.multiplyScalar(d).sub(next))
  return end(hand)
}

// Keep the long axis of the hand aligned with the forearm. The thumb
// rolls towards the shaft whether it is carried or fixed to a door.
export function shaftFrame(elbow,target,shaft,axial=false){
  const forward=target.clone().sub(origin(elbow)).normalize()
  if(axial&&Math.abs(forward.dot(shaft))<.999)forward.projectOnPlane(shaft).normalize()
  const across=shaft.clone().projectOnPlane(forward)
  if(across.lengthSq()<.0001){
    const fallback=Math.abs(forward.y)<.95?v(0,1,0):v(1,0,0)
    across.copy(fallback).projectOnPlane(forward)
  }
  across.normalize()
  const x=across.clone().cross(forward).normalize()
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,forward.negate(),across))
}

export function gripTool({root,limbs},{right,left,scale,axis,leftAxis=axis}){
  const space=root.parent
  root.updateWorldMatrix(true,true)
  const shaft=v()
  for(const [i,limb] of limbs.entries()){
    shaft.fromArray(i===0?axis:leftAxis).transformDirection(space.matrixWorld)
    const {hand,elbow,sign,fingers}=limb
    const target=space.localToWorld(v(...(i===0?right:left)).divideScalar(scale))
    const pad=v(-sign*grip[0],grip[1],grip[2])
    reach(limb,target,node=>pad.clone().applyMatrix4(node.matrixWorld))
    const q=shaftFrame(elbow,target,shaft)
    const wrist=target.clone().sub(pad.applyQuaternion(q))
    reach(limb,wrist,origin)
    hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert().multiply(q)
    hand.updateWorldMatrix(false,true)
    for(const [j,finger] of fingers.entries())finger.rotation.z=-sign*(1.18+j*.044)
  }
}
