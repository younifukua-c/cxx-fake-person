import * as T from '/three/three.module.js'
import {actorRig} from './actor-rig.js'
import {dress,miniatureLeg,sleeves} from './miniature-costume.js'
import {dailyPortraits} from './miniature-portrait.js'
import {faceData} from './miniature-head.js'
import {wardrobe} from './miniature-fabric.js'
import {batchParts} from './sculpt.js'
import {origin,reach} from './arm-reach.js'
import {checkRig} from './rig-binding.js'
import {smooth} from '../core/gait.js'
import {contact} from './interior-craft.js'

const vec=(...v)=>new T.Vector3(...v)
export async function keeper(scene){
  const id='zhou'
  const [atlas,head,clothes]=await Promise.all([faceData(),dailyPortraits(),wardrobe([id],true)])
  const rig=actorRig(scene,id)
  const {limbs,root,pelvis,spine}=rig
  rig.expression=head(rig.head,id,atlas)
  rig.drape=dress(spine,pelvis,id,clothes[id])
  const shoes=limbs.map(limb=>miniatureLeg(limb,clothes[id]))
  const hands=limbs.map(limb=>{
    const parts=sleeves(limb,id,clothes[id])
    limb.thumb=parts.thumb
    return parts
  })
  batchParts(root)
  checkRig(rig)
  contact(root,0,6,0,300,210)
  const right=limbs[0],{hand,elbow}=right
  const hook=vec(5,-50,1)
  function pose(room,dt,props){
    const {p,held,action,bend}=room
    root.position.set(p.x,3,p.z)
    rig.cupPose=bend?{bend:bend*.89,extend:0,tip:0,sip:0,sink:0}:null
    rig.update(p,dt)
    const grasp=action?(action.put?1-smooth(.53,.68,action.t):smooth(.31,.48,action.t)):held?1:0
    const amount=action?(action.put?1-smooth(.57,.96,action.t):smooth(.05,.45,action.t)):held?1:0
    rig.head.rotation.x-=.48*bend
    rig.head.rotation.x+=.13*(held?1:0)*(1-bend)*(1-p.gait.velocity)
    limbs[1].arm.rotation.x+=.42*bend
    pelvis.updateMatrix()
    shoes.forEach((shoe,i)=>shoe(p.gait.legs[i].lift))
    for(const item of room.items){
      const prop=props.get(item.id)
      prop.position.set(item.x,4,item.z)
      prop.rotation.set(0,item.yaw,0)
    }
    hands[0].thumb.rotation.z=.34+.48*grasp
    if(!amount)return
    root.updateMatrixWorld(true)
    const unit=action?.item||held
    // One wrist target in world space for the entire lift. The case hangs
    // under the knuckles, independently of the forearm's rotation.
    const sway=p.gait.travel
    const socket=root.localToWorld(vec(-267,576+10*p.gait.roll,83+51*sway))
    if(action)socket.lerp(vec(action.at.x,4+unit.grip,action.at.z),bend)
    const q=root.quaternion.clone()
    const wrist=socket.clone().sub(hook.clone().applyQuaternion(q))
    const rest=hand.getWorldQuaternion(new T.Quaternion())
    reach(right,origin(hand).lerp(wrist,amount),origin)
    hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert().multiply(rest.slerp(q,amount))
    right.fingers.forEach((f,i)=>f.rotation.z+=(1.28+.06*i-f.rotation.z)*grasp)
    hand.updateWorldMatrix(false,true)
    if(held){
      const prop=props.get(held.id)
      prop.rotation.set((1-bend)*(.075*sway+.019*Math.sin(p.elapsed*4)),root.rotation.y,0,'YXZ')
      prop.position.copy(hand.localToWorld(hook.clone())).sub(vec(0,held.grip,0).applyQuaternion(prop.quaternion))
    }
  }
  return {pose,root}
}
