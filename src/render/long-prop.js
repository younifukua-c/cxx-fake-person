import {smooth} from '../core/gait.js'
import {grip} from './actor-contacts.js'

// Lift clear of the thighs, move the carrying elbow out, then turn the
// prop alongside the body. Reverse the same path to settle into the seat.
export function longPropPose(seat){
  const lap=smooth(.44,.98,seat)
  const clear=smooth(.02,.36,seat)*(1-smooth(.62,.98,seat))
  const across=smooth(.13,.57,seat)
  return {lap,clear,across}
}

export function carryingArm({lap,clear},step,follow){
  return {
    shoulder:(.04+.11*follow)*(1-lap)-.23*lap-.34*clear,
    flex:(.26+.05*step)*(1-lap)+1.59*lap+.78*clear,
    inward:.03+.33*lap-.15*clear,
    open:.18+.31*clear-.09*lap
  }
}

export function alignLongProp(prop,hand,wrist,pose,time){
  const {lap,across}=pose
  prop.rotation.set(0,-1.47*(1-across),-.61+(.78+.046*Math.sin(time*2.9))*across,'YXZ')
  hand.localToWorld(wrist.set(...grip))
  prop.parent.worldToLocal(wrist)
  // Keep one point on the wood in the palm throughout the handoff.
  prop.position.set(-65*lap,0,0).applyQuaternion(prop.quaternion).add(wrist)
}
