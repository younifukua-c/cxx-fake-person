import {skeleton} from '../core/actor-spec.js'
import {smooth} from '../core/gait.js'

// Landing loads the legs quickly, then the joints extend more slowly.
// Both the eye and the skeleton follow this envelope, in their own units.
export function jumpCompression(jump){
  const t=jump?.landing??0
  return smooth(0,.36,t)*(1-smooth(.36,1,t))
}

// The simulation owns the vertical trajectory. Tuck the heels under
// the hips while airborne, and resume the live stride before ground contact.
export function jumpPose(jump){
  const t=jump.phase,land=jumpCompression(jump)
  const tuck=smooth(.02,.44,t)*(1-smooth(.49,.96,t))
  const push=smooth(0,.23,t)*(1-smooth(.25,.6,t))
  const swing=smooth(0,.29,t)*(1-smooth(.33,1,t))
  return {land,tuck,push,swing}
}

export function balanceArms({arm,elbow,sign},{swing,land}){
  arm.rotation.x-=swing*(.55+sign*.11)
  arm.rotation.z+=sign*(.21*swing+.13*land)
  elbow.rotation.x-=.32*swing+.15*land
}

// Roll the ankle about the contact patch of the boot. Keep the footprint
// in gait unchanged, including during the two-footed part of a slow step.
export function ankleTarget(leg,weight,setback,floorSit,jump){
  const {sign,forward,lift}=leg
  const back=smooth(88,230,-forward),front=smooth(86,193,forward)
  const rock=weight*(.265*back-.105*front)*(1-smooth(0,62,lift))
  const pivot=rock>0?108:-46
  const ankle=skeleton.ankleHeight
  const c=Math.cos(rock),s=Math.sin(rock)
  const foot={
    side:leg.side+sign*floorSit*111,
    forward:forward+setback+floorSit*(167+sign*42)+ankle*s+pivot*(1-c),
    lift:lift+pivot*s-ankle*(1-c),tilt:leg.tilt+rock
  }
  if(jump){
    const {tuck,push}=jump
    foot.forward+=tuck*(-34-68*sign-foot.forward)
    foot.lift+=tuck*(96-20*sign-foot.lift)+23*push
    foot.tilt+=tuck*(.26+.11*sign-foot.tilt)+.19*push
  }
  return foot
}
