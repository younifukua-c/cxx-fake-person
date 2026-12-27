import {ageYears,backPitch} from '../core/aging.js'
import {smooth} from '../core/gait.js'

// Apply after the breathing/idle pose, before the arm solvers. Deep bends
// and bed poses already have their own spine and head targets.
export function agePosture({spine,head},p){
  if(p.bed)return
  const pitch=backPitch(ageYears(p))*(1-smooth(.2,.95,Math.abs(spine.rotation.x)))
  spine.rotation.x+=pitch
  head.rotation.x-=pitch*.6
}
