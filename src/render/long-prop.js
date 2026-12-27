import {smooth} from '../core/gait.js'
import {grip} from './actor-contacts.js'
import {origin,reach} from './arm-reach.js'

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
  const {lap,across,clear}=pose
  // Keep the stock below the cuff. As the forearm folds, tip the butt
  // down before swinging it across the knees, then settle onto the lap.
  const pitch=(-.16+.91*clear)*(1-across)+(.17+.014*Math.sin(time*2.9))*across
  prop.rotation.set(0,-1.47*(1-across),pitch,'YXZ')
  hand.localToWorld(wrist.set(...grip))
  prop.parent.worldToLocal(wrist)
  // Keep one point on the wood in the palm throughout the handoff.
  prop.position.set(-65*lap,0,0).applyQuaternion(prop.quaternion).add(wrist)
}

// The hand, cloth and stock share one moving point in prop space. The
// carrying hand establishes that frame first, including during a turn.
export function wipeStock(prop,limb,lap,t){
  const pressure=smooth(.57,1,lap)
  if(!pressure){prop.userData.wipe=null;return}
  const phase=t*3.8+.23*Math.sin(t*1.7)
  const x=-140+46*Math.sin(phase)
  const motion=prop.userData.wipe??={}
  Object.assign(motion,{x,pressure,drag:Math.cos(phase)})
  limb.elbow.updateWorldMatrix(true,true)
  const wrist=origin(limb.hand)
  // Clear the timber on the approach, then settle onto the cloth. A linear
  // wrist path cuts through the stock as the fingers start to close.
  const target=prop.worldToLocal(wrist).lerp(wrist.clone().set(x-8,stockTop(x)+25,-34),pressure)
  target.y+=4*pressure*(1-pressure)*55
  reach(limb,prop.localToWorld(target),origin)
}

// Top of the bevelled wood, in miniature units.
export function stockTop(x){
  if(x< -178)return 22+.10*(x+178)
  if(x< -118)return 22
  if(x< -89)return 22-.31*(x+118)
  return 13+.055*(x+89)+10*smooth(-67,-58,x)
}
