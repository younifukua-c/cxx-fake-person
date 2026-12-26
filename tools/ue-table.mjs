// Coordinates in manor space. Keep the enamel cup still on the dining table
// until the fingers close and after the base touches the wood again.
import * as T from 'three'
import {reach,origin} from '/src/render/arm-reach.js'
import {depth,smooth} from '/src/core/gait.js'
import {feet} from '/src/core/room.js'

export const start=[1080,395],end=[965,332],heading=-2.3,turn=2.64
export const duration=9,drinkAt=3.82,size=.88
export const shots=[0,75,90,111,157,212,248]
export const holding=t=>t>=3&&t<=7.4
const V=(...xyz)=>new T.Vector3(...xyz)
const Q=()=>new T.Quaternion()
const level=Q().setFromAxisAngle(V(0,1,0),Math.PI/2-turn)
const wristPose=Q().setFromAxisAngle(V(1,0,0),-Math.PI/2)
const table=V(925,108,748)
let worstGripCm=0,worstRestCm=0,heightCm=0
let rig

export function adjust(groups,p,s,bindScale){
  rig??=Object.fromEntries(Array.from(groups,([node,bone])=>[bone.name,node]))
  const {EnamelCup:cup,UpperArm_R:arm,Elbow_R:elbow,Hand_R:hand}=rig
  if(!cup||!arm||!elbow||!hand)throw Error('Table take requires the daily household rig')
  // The authoring camera varies character height with depth. UE already
  // supplies perspective, so attachment targets use the bind scale throughout.
  const units=bindScale*size
  const offset=V(p.x,0,feet(p)/depth)
  const f=smooth(3,3.72,s)*(1-smooth(6.58,7.4,s))
  const fixed=table.clone().sub(offset).divideScalar(units)
  const base=fixed.clone().lerp(origin(cup),f)
  base.y+=Math.sin(f*Math.PI)*65
  const orientation=level.clone().slerp(cup.getWorldQuaternion(Q()),f)
  cup.position.copy(cup.parent.worldToLocal(base.clone()))
  cup.quaternion.copy(cup.parent.getWorldQuaternion(Q()).invert()).multiply(orientation)
  cup.updateWorldMatrix(false,true)
  if(!holding(s))worstRestCm=Math.max(worstRestCm,origin(cup).distanceTo(fixed)*units*.8)
  heightCm=Math.max(heightCm,(base.y-fixed.y)*units*.8)

  const weight=smooth(2.25,2.95,s)*(1-smooth(7.45,8.15,s))
  if(!weight)return
  const wrist=cup.localToWorld(V(-70,31,-47))
  const goal=origin(hand).lerp(wrist,weight)
  goal.y+=Math.sin(weight*Math.PI)*38
  const relaxed=hand.getWorldQuaternion(Q())
  reach({arm,elbow,hand},goal,origin)
  hand.quaternion.copy(elbow.getWorldQuaternion(Q()).invert())
    .multiply(relaxed.slerp(orientation.multiply(wristPose),weight))
  const grip=smooth(2.85,3,s)*(1-smooth(7.4,7.55,s))
  for(const [j,name] of ['Index_R','Middle_R','Ring_R','Little_R'].entries()){
    const finger=rig[name]
    finger.rotation.z=T.MathUtils.lerp(finger.rotation.z,1.06+j*.06,grip)
    finger.rotation.x=T.MathUtils.lerp(finger.rotation.x,(j-1.5)*.026,grip)
  }
  rig.Thumb_R.quaternion.slerp(Q().setFromEuler(new T.Euler(.08,0,.54)),grip)
  hand.updateWorldMatrix(false,true)
  if(holding(s))worstGripCm=Math.max(worstGripCm,origin(hand).distanceTo(wrist)*units*.8)
}

export function results(){
  return {scale:size,worstGripCm,worstRestCm,heightCm,tableCm:[table.x*.8,table.z*.8,table.y*.8]}
}
