import {MathUtils,Quaternion,Vector3} from '/three/three.module.js'
import {handsUnavailable} from '../core/inspection-handoff.js'
import {palmScan,palmTarget} from './inspection-pad.js'

const {clamp,smoothstep,lerp}=MathUtils
const xAxis=new Vector3(1,0,0),yAxis=new Vector3(0,1,0)
const desired=new Quaternion(),bend=new Quaternion(),roll=new Quaternion()
const hands={leftHand:1,rightHand:-1}
const region=sign=>sign<0?'rightHand':'leftHand'

// Split the turn between the elbow and the wrist, as in the eye-level
// study. Both the fitted model and the live inset use this same motion.
export function presentHand(limb,{phase,yaw}){
  const {arm,elbow,hand,sign:s}=limb
  const reach=smoothstep(phase,0,.56),lift=smoothstep(phase,.22,.84),turn=smoothstep(phase,.42,1)
  const twist=-s*(.14+.19*lift+1.02*turn)
  desired.setFromAxisAngle(yAxis,yaw-.08*s).multiply(bend.setFromAxisAngle(xAxis,-.36-.42*lift))
  arm.quaternion.slerp(desired,reach)
  desired.setFromAxisAngle(xAxis,-.95-.91*lift).multiply(roll.setFromAxisAngle(yAxis,twist))
  elbow.quaternion.slerp(desired,reach)
  desired.setFromAxisAngle(yAxis,-twist).multiply(bend.setFromAxisAngle(xAxis,-.03-.41*lift))
    .multiply(roll.setFromAxisAngle(yAxis,twist-.19*turn*s))
  hand.quaternion.slerp(desired,reach)
  elbow.userData.fitSleeve?.()
}

export function canPresent(p,rig,limb,yaw){
  if(!limb||!p||p.walking||p.private||p.bed||p.gesture||p.phonePose||handsUnavailable(p))return false
  if(!['idle','listen','wait','chat','look','rest','watch'].includes(p.task)||Math.cos(yaw)<.54)return false
  if(rig.rifle?.visible&&(limb===rig.limbs[1]||rig.rifle.userData.wipe))return false
  return !rig.knife?.visible&&!rig.ladle?.visible&&!rig.bowl?.visible
}

// A requested palm stays part of the ordinary skeleton. A new work task,
// occupied hand or a turn away immediately gives that arm back to its owner.
export function inspectionPresentation(person,lens){
  const {rig}=person
  const {limbs,head}=rig
  const state={phase:0,yaw:0,sign:0,apply:limb=>presentHand(limb,state)}
  let raised=false,last,available=false
  const bySide=side=>limbs.find(limb=>limb.sign===side)
  const chosen=()=>bySide(hands[lens.frame().region])
  function identify(node){
    for(;node;node=node.parent){
      const limb=limbs.find(l=>l.hand===node)
      if(limb)return region(limb.sign)
    }
  }
  function focus(id,still){
    const duration=still?0:430
    if(id==='face')return lens.seek(id,out=>head.localToWorld(out.set(0,31,55)),1.82,duration)
    if(id==='full')return lens.seek(id,null,undefined,duration)
    const limb=bySide(hands[id])??chosen()
    if(!limb)return false
    const {hand,sign}=limb
    if(id==='print'){
      if(!raised||state.phase<1||state.sign!==sign)return false
      return lens.seek(region(sign),out=>{
        const pad=palmTarget(hand)
        if(pad)return out.copy(pad.point)
      },22,duration)
    }
    if(id==='showPalm'||id==='lowerPalm'){
      if(id==='showPalm'&&(!available||state.phase>0))return false
      raised=id==='showPalm'
      if(raised)state.sign=sign
      if(still)state.phase=+raised
    }else if(!hands[id])return false
    return lens.seek(region(sign),out=>hand.localToWorld(out.set(0,-45,0)),2.82,duration)
  }
  function step(p,time,exchange,still){
    const {yaw}=lens.frame()
    const dt=last==null?0:clamp(time-last,0,.12)
    last=time
    const limb=chosen()
    available=!exchange&&canPresent(p,rig,limb,yaw)&&!!palmScan(limb.hand)
    if(!limb||state.sign!==limb.sign)raised=false
    if(!available&&state.sign===limb?.sign||exchange||!canPresent(p,rig,bySide(state.sign),yaw)){
      if(raised&&!exchange)focus(region(state.sign),still)
      raised=false
      state.phase=0
    }
    state.phase=still?+raised:clamp(state.phase+dt*(raised?1.14:-1.65),0,1)
    state.yaw=clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw))-rig.spine.rotation.y,-.63,.63)
    return state.phase?state:null
  }
  function pose(){
    if(!state.phase)return
    const limb=bySide(state.sign)
    presentHand(limb,state)
    const flex=palmScan(limb.hand)?.userData.palmFlex
    if(flex)flex.value=lerp(flex.value,.72,smoothstep(state.phase,.4,1))
  }
  return {step,pose,focus,identify,get status(){
    if(raised)return state.phase===1?'open':'lifting'
    if(state.phase)return 'lowering'
    return available?'free':''
  }}
}
