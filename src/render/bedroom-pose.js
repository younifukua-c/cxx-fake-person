import {bedrooms,mattresses,mattressTop} from '../core/bedroom-layout.js'
import {depth} from '../core/country-space.js'
import {actorScale} from '../core/gait.js'

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const roll=p=>ease(((p.bedPose??1)-.27)/.73)
const restHip=654,backToHip=116

// Bend at the hips first. Keep the thighs level on the mattress as the
// shoulders lower and the knees unfold. The outer node supplies the pitch.
export function restingPose(rig,p){
  const {root,head,spine,pelvis,limbs,rifle}=rig
  const lie=roll(p),bend=ease((p.bedPose??1)/.4)*(1-lie)
  root.rotation.y=0
  head.rotation.set(.075+.13*bend,.21*lie,-.035)
  spine.rotation.set(.16*bend+.024*Math.sin(p.elapsed*1.4),0,0)
  // A save may restore the sleeper on a rig just used by a seated actor.
  pelvis.position.set(0,restHip,0)
  pelvis.rotation.set(0,0,0)
  rifle.visible=false
  for(const {arm,elbow,hand,thigh,shin,boot,sign} of limbs){
    arm.rotation.set(.06-.25*bend,0,sign*.036)
    elbow.rotation.set(-.14-.06*sign,-sign*.18,0)
    hand.rotation.set(.07,sign*.43,0)
    thigh.rotation.set(-1.34*bend-.04,0,sign*.035)
    shin.rotation.set(1.28*bend+.08,0,0)
    boot.rotation.set(.18*lie,sign*.19,0)
  }
  rig.drape?.(limbs,spine.rotation.x)
}

export function onMattress(o,p){
  if(!p.bed){o.quaternion.identity();return}
  const {room,axis}=mattresses[p.bed.id]
  const {yaw,foot}=bedrooms[room]
  const t=ease((p.bedPose??1)/.75),angle=-Math.PI/2*roll(p)
  const scale=actorScale(p),hip=scale*restHip
  const [x,z]=foot(axis+p.bed.offset,28+p.height-hip)
  const height=hip+(mattressTop+scale*backToHip-hip)*ease((p.bedPose??1)/.4)
  const forward=-Math.sin(angle)*hip
  o.rotation.set(angle,yaw*t,0,'YXZ')
  o.position.lerp({x:x+forward*Math.sin(yaw),y:height-hip*Math.cos(angle),
    z:z/depth+forward*Math.cos(yaw)},t)
}
