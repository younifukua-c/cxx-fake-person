import {actorScale,depth,smooth} from '../core/gait.js'
import {feet} from '../core/walk-plane.js'
import {curlGrip,holdingPoint} from './inspection-transfer.js'

// The portrait cells holding the two rigs have unrelated translations.
// Convert only the local pose, then use the two feet on the estate floor.
function toOther(from,a,to,b,point){
  const p=from.root.parent.worldToLocal(from.spine.localToWorld(point))
  p.multiplyScalar(actorScale(a))
  p.x+=a.x-b.x
  p.z+=(feet(a)-feet(b))/depth
  p.divideScalar(actorScale(b))
  return to.spine.worldToLocal(to.root.parent.localToWorld(p))
}

// Reach from the hips, keeping both sets of feet fixed. Facing the other
// person matters in the guide when the keeper stood side-on at the desk.
export function faceTransfer(person,giver,receiver,{viewer,progress}){
  const dx=viewer.x-person.x,dz=(feet(viewer)-feet(person))/depth
  const attending=smooth(.32,.68,progress)
  const effort=attending*(1-smooth(.835,1,progress))
  const lean=effort*.29*smooth(100,159,Math.hypot(dx,dz))
  function turn(rig,x,z,weight){
    const {spine,root}=rig
    const toward=spine.position.clone().set(x,0,z).normalize().applyQuaternion(root.quaternion.clone().invert())
    const yaw=Math.atan2(toward.x,toward.z)
    spine.rotation.y+=Math.min(.96,Math.max(-.96,.8*yaw))*weight
    const axis=toward.set(toward.z,0,-toward.x)
    spine.quaternion.premultiply(spine.quaternion.clone().setFromAxisAngle(axis,lean))
  }
  turn(giver,dx,dz,effort)
  turn(receiver,-dx,-dz,attending)
}

function armReach({elbow,hand,sign}){
  hand.updateWorldMatrix(true,false)
  const pad=elbow.worldToLocal(holdingPoint(hand,sign,hand.position.clone()))
  return elbow.position.length()+pad.length()-3
}

// Find a grip both arms can reach. A target on the line between the
// shoulders is the fallback for a long reach, never a stretched elbow.
function shareReach(meet,giving,taking,convert,back,span){
  const from=giving.arm.position,to=taking.arm.position
  const far=back(to.clone()).sub(span)
  const own=armReach(giving),other=armReach(taking)
  const across=convert(meet.clone().add(span)).sub(to)
  if(across.length()>other)meet.copy(back(across.setLength(other).add(to))).sub(span)
  if(meet.distanceTo(from)<=own)return
  const mid=from.clone().lerp(far,own/(own+other))
  const delta=meet.clone().sub(mid)
  const offset=mid.clone().sub(from)
  const dot=offset.dot(delta)
  const root=dot*dot+delta.lengthSq()*(own*own-offset.lengthSq())
  const t=(Math.sqrt(Math.max(0,root))-dot)/Math.max(.001,delta.lengthSq())
  meet.copy(mid).addScaledVector(delta,Math.max(0,Math.min(t,1)))
}

function reachPad(limb,target,weight){
  if(!weight)return
  const {arm,elbow,hand,sign}=limb
  const spine=arm.parent
  arm.updateWorldMatrix(true,true)
  const origin=arm.position
  const point=node=>spine.worldToLocal(node.position.clone().setFromMatrixPosition(node.matrixWorld))
  const joint=point(elbow).sub(origin)
  const tip=spine.worldToLocal(holdingPoint(hand,sign,target.clone())).sub(origin)
  const axis=target.clone().sub(origin)
  const a=joint.length(),b=tip.distanceTo(joint)
  const d=Math.max(Math.abs(a-b)+3,Math.min(a+b-2,axis.length()))
  if(axis.lengthSq()<1)return
  axis.normalize()
  const along=(d*d+a*a-b*b)/(2*d)
  const across=Math.sqrt(Math.max(0,a*a-along*along))
  // The elbow points down and out of the ribs, even during reversal.
  const bend=axis.clone().set(sign*.57,-1,-.32).projectOnPlane(axis)
  if(bend.lengthSq()<.001)bend.set(sign,0,0).projectOnPlane(axis)
  const next=bend.setLength(across).addScaledVector(axis,along)
  const rotate=(bone,before,after)=>{
    const turn=bone.quaternion.clone().setFromUnitVectors(before.normalize(),after.normalize())
    const solved=turn.multiply(bone.quaternion)
    bone.quaternion.slerp(solved,weight)
  }
  const forearm=tip.sub(joint).applyQuaternion(arm.quaternion.clone().invert())
  rotate(arm,joint,next.clone())
  const direction=axis.multiplyScalar(d).sub(next).applyQuaternion(arm.quaternion.clone().invert())
  rotate(elbow,forearm,direction)
  arm.updateWorldMatrix(true,true)
}

// The giver and the keeper reach opposite ends of the loop. Leave a
// shoulder-width channel for the bag instead of pushing it into the keeper.
export function receivePack(person,giver,receiver,frame,grip,span){
  const {viewer,progress:u,side}=frame
  const giving=giver.limbs.find(l=>l.sign===side)
  const taking=receiver.limbs.find(l=>l.sign===-side)
  const convert=p=>toOther(giver,person,receiver,viewer,p)
  const back=p=>toOther(receiver,viewer,giver,person,p)
  const centre=back(grip.clone().set(0,0,0))
  const meet=grip.clone()
  meet.z=Math.min(meet.z,Math.max(184,centre.z*.52))
  meet.x+=centre.x*.28
  shareReach(meet,giving,taking,convert,back,span)
  const reach=smooth(.46,.65,u)
  reachPad(giving,meet,reach)
  giver.spine.worldToLocal(holdingPoint(giving.hand,side,grip))
  const pass=smooth(.835,1,u)
  const target=convert(grip.clone().add(span))
  target.lerp(grip.clone().set(-side*194,103,231),pass)
  const take=smooth(.53,.8,u)
  curlGrip(taking,smooth(.76,.835,u))
  reachPad(taking,target,take)
  if(pass){
    const held=receiver.spine.worldToLocal(holdingPoint(taking.hand,-side,target))
    grip.copy(back(held)).sub(span)
  }
}
