import {atPen} from './estate-layout.js'
import {drink,overnightCare} from './animal-needs.js'
export {overnightUse} from './animal-needs.js'
import {depth} from './country-space.js'

// Coordinates are relative to the same rotated paddock as the trough mesh.
export const spigot={x:281,z:5,h:100}
const [x,y]=atPen(spigot.x,spigot.z)
export const penValve={id:'penValve',kind:'valve',zone:'yard',x,y,height:spigot.h,
  stand:atPen(334,26),rx:24,ry:24}
export const drinkingTub={x:160,z:-24,turn:1.34}
const [u,v]=atPen(drinkingTub.x,drinkingTub.z)
const vertical=Math.sqrt(1-depth**2)
export function tubAt(a,b){
  return Math.abs(a-u)<27&&Math.abs(b-v+vertical*27)<32
}

// Litres. An old save starts with a partly filled tank and trough.
export const penCapacity={tank:112,tub:38}
const initial=Object.freeze({tank:42,tub:15,open:false})
export const penWater=life=>life?.penWater??initial
export function valveAction(life){
  const {tank,tub,open}=penWater(life)
  if(open)return 'shutValve'
  if(tub>=penCapacity.tub)return 'fullTub'
  return tank>0?'openValve':'dryTank'
}
export function turnValve(life,action){
  if(action!==valveAction(life))return 'reach'
  if(action==='fullTub'||action==='dryTank')return action
  life.penWater={...penWater(life),open:action==='openValve'}
  return life.penWater.open?'flowing':'stopped'
}
export function advancePenWater(life,rain,elapsed,day){
  if(!(elapsed>0))return
  const state=life.penWater??={...initial}
  // Only settle stock used by the herd during skipped nights. Resuming a
  // manual save during the same day must not debit the trough again.
  if(Number.isInteger(day)){
    const nights=Math.max(0,day-(life.penWaterDay??day))
    if(nights)state.tub=overnightCare(life,state.tub,nights)
    life.penWaterDay=Math.max(day,life.penWaterDay??day)
  }
  // The shelter roof drains into a covered cistern. Use elapsed simulation
  // time, never render ticks, so looking away doesn't suspend the flow.
  state.tank=Math.min(penCapacity.tank,state.tank+Math.max(0,rain)*elapsed*1.18)
  if(state.open){
    const volume=Math.min(state.tank,penCapacity.tub-state.tub,elapsed*1.6)
    state.tank-=volume
    state.tub+=volume
    if(state.tank<=0||state.tub>=penCapacity.tub)state.open=false
  }
  state.tub=drink(life,state.tub)
}
