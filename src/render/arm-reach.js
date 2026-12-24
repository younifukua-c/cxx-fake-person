import * as T from '/three/three.module.js'
import {depth} from '../core/gait.js'
import {palm,vertical} from './actor-contacts.js'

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
