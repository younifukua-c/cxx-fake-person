import {sillPlant} from './step-over.js'
import {depth} from './country-space.js'
import {heldCup,handsBusy,waterBlock} from './drinking.js'

// Millilitres in the root ball. Use the household clock, never real time or
// preview weather. No per-frame simulation is needed while the room is away.
const capacity=300,wet=210,target=240,lossPerDay=48
const firstMorning={ml:105,at:540}
const now=(day,minute)=>(day-1)*1440+minute
function water(life,day,minute){
  const soil=life?.windowIvy??firstMorning
  return Math.max(0,soil.ml-Math.max(0,now(day,minute)-soil.at)*lossPerDay/1440)
}
export function ivyMoisture(life,adding=0){
  return Math.min(1,(water(life,life?.plan?.day??1,life?.bodyMinute??540)+adding)/capacity)
}

// The pouring lip reaches the soil closer to the shoes than the fingertips.
// The slight lateral offset keeps the right hand above the rim.
const stance=pour=>[sillPlant.x+(pour?10:6),sillPlant.y-depth*(pour?29:54)]
function ready(s,p){
  if(s.ending||p.recovery||p.doorAction||p.zone!==sillPlant.zone||waterBlock(p)||p.cupMotion||
    p.fishing||!p.cupId&&handsBusy(p))return {error:'management.treeError.busy'}
  if(!p.cupId)return {ml:0}
  const cup=heldCup(s,p)
  if(cup?.id!==p.cupId||cup.place!=='hand'||!(cup.ml>0))return {error:'cup.empty'}
  if(cup.dirty)return {error:'cup.dirty'}
  const soil=water(s.life,s.day,s.minute)
  if(soil>=wet)return {error:'management.ivy.wet'}
  return {cup,ml:Math.min(cup.ml,Math.floor(target-soil))}
}

export function careForIvy(s,actor,notice){
  const p=actor.person,day=s.day
  const {cup,error}=ready(s,p)
  if(error)return notice(error)
  const at=stance(!!cup)
  const close=()=>s.day===day&&!p.walking&&Math.hypot(p.x-at[0],(p.y-at[1])/depth)<3
  if(!actor.go(at,()=>{
    if(!close())return
    const action=ready(s,p)
    if(action.error)return notice(action.error)
    if(action.cup!==cup)return
    p.target=Math.PI/2
    const {ml}=action
    let completed=false
    function finish(){
      if(completed||!close())return
      completed=true
      const check=ready(s,p)
      if(check.error||check.cup!==cup||check.ml<ml)return
      const soil=water(s.life,s.day,s.minute)
      if(!cup)return notice(soil>=wet?'management.ivy.wet':soil<120?'management.ivy.dry':'management.ivy.damp')
      cup.ml-=ml
      s.life.windowIvy={ml:soil+ml,at:now(day,s.minute)}
      notice('management.ivy.poured',ml)
    }
    if(actor.perform(cup?'tend':'handleItem',cup?1.8:1.22,finish)===false)return notice('management.treeError.busy')
    // Track the pot in first person. During a pour the cup solver owns the
    // hand, so the camera follows the mark without a static palm constraint.
    p.active.homeReach={x:sillPlant.x,y:sillPlant.y,h:sillPlant.soilHeight,moving:!!cup}
    if(cup)p.active.rootWater=ml
    p.active.ivy=true
  }))notice('management.blocked')
}
