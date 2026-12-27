import {atPen,byre} from './estate-layout.js'
import {drink,overnightCare,useReserves} from './animal-needs.js'
import {advanceSips,channel} from './pen-sips.js'
export {overnightUse} from './animal-needs.js'
import {depth} from './country-space.js'

// Coordinates are relative to the same rotated paddock as the trough mesh.
export const spigot={x:281,z:5,h:100}
const [x,y]=atPen(spigot.x,spigot.z)
export const penValve={id:'penValve',kind:'valve',zone:'yard',x,y,height:spigot.h,
  stand:atPen(334,26),rx:24,ry:24}
export const drinkingTub={x:160,z:-24,turn:1.34,width:91,depth:56}
const [u,v]=atPen(drinkingTub.x,drinkingTub.z)
const [railX,railY]=atPen(channel.x,channel.z)
const vertical=Math.sqrt(1-depth**2)
export function tubAt(a,b){
  if(Math.abs(a-u)<31&&Math.abs(b-v+vertical*27)<32)return true
  const dx=a-railX
  return Math.abs(dx)<channel.width/2*Math.cos(byre.yaw)&&
    Math.abs(b-railY+dx*depth*Math.tan(byre.yaw)+channel.level*vertical)<4
}

// Litres. An old save starts with a partly filled tank and trough.
export const penCapacity={tank:112,tub:38}
// 125 scene units per metre. The plank floor displaces the lower volume.
const risePerLitre=125**3/(1000*drinkingTub.width*drinkingTub.depth)
export const tubLevel=litres=>38.5-(penCapacity.tub-litres)*risePerLitre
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
// Three daytime rounds, plus the unspent portion at dawn. A skipped day
// and a day spent on the map consume the same stock as a day spent at home.
export function settlePen(life,day,minute=0,seconds){
  if(!Number.isInteger(day)||day<life.penWaterDay)return
  const round=Number(minute>=450)+Number(minute>=735)+Number(minute>=1050)
  const nights=day-(life.penWaterDay??day)
  life.penWaterDay=day
  if(nights||round>(life.penRound??0)){
    const state=life.penWater??={...initial}
    if(nights){
      delete life.penSips
      state.tub=overnightCare(life,state.tub,nights)
    }
    const quarters=round-(life.penRound??0)
    if(seconds==null&&!life.penSips)state.tub=useReserves(life,state.tub,quarters)
    else useReserves(life,0,quarters)
    life.penRound=round
  }
  if(seconds>0&&(life.animals||life.penSips)){
    const state=life.penWater??={...initial}
    state.tub=advanceSips(life,state.tub,seconds)
  }
}
// Bulk catch-up outside the live simulation.
export function advancePenWater(life,rain,elapsed,day){
  if(!Number.isFinite(elapsed)||elapsed<=0)return
  settlePen(life,day)
  fillPenWater(life,rain,elapsed)
  if(!life.penSips)life.penWater.tub=drink(life,life.penWater.tub)
}
export function fillPenWater(life,rain,elapsed){
  if(!Number.isFinite(elapsed)||elapsed<=0)return
  const state=life.penWater??={...initial}
  // The shelter roof drains into a covered cistern. Use elapsed simulation
  // time, never render ticks, so looking away doesn't suspend the flow.
  state.tank=Math.min(penCapacity.tank,state.tank+Math.max(0,rain)*elapsed*1.18)
  if(state.open){
    const volume=Math.min(state.tank,penCapacity.tub-state.tub,elapsed*1.6)
    state.tank-=volume
    state.tub+=volume
    if(state.tank<=0||state.tub>=penCapacity.tub)state.open=false
  }
}
