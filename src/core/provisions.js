import rules from '../stories/survival.json' with {type:'json'}
import {qualified} from './skills.js'
import {draw} from './random.js'
import {digest,exertBody,nightNeeds} from './body-needs.js'
import {energyLimit,energyReserve} from './stamina.js'
import {nightSchedule} from './night-schedule.js'
import {gardenShift,ripeBed} from './garden-stock.js'
import {seasonOf} from './estate-calendar.js'

export const {goods,plots,jobs,traders,places,pursuits,rooms}=rules
export const members=s=>Object.keys(s.people).filter(id=>s.people[id].alive&&s.people[id].home)
export const clamp=n=>Math.min(100,Math.max(0,n))
export {energyReserve}
// Voluntary effort always leaves enough energy to stop and recover.
export function spendEnergy(p,cost){
  if(p.alive!==false&&p.energy>0){
    exertBody(p,cost)
    p.energy=Math.min(energyLimit(p),Math.max(energyReserve,p.energy-cost))
  }
}
export function checkExhaustion(p){
  if(p.alive&&p.energy<=0){
    p.energy=p.health=0
    p.alive=false
    p.job='rest'
    p.cause='exhaustion'
    delete p.recovery
  }
}
export const lossEnding=p=>p.cause==='exhaustion'?'exhaustion':'famine'
export const canPay=(s,cost)=>Object.entries(cost).every(([k,n])=>s.stock[k]>=n)
export function missingGoods(s,cost){
  return Object.fromEntries(Object.entries(cost).flatMap(([key,n])=>{
    const missing=n-(s.stock[key]??0)
    return missing>0?[[key,missing]]:[]
  }))
}
export function change(s,items,sign=1){
  for(const [k,n] of Object.entries(items))s.stock[k]+=n*sign
}
export function condition(p){
  return Math.min(1,.42+.58*Math.min(p.health/55,p.energy/36,p.full/36,p.water/36))
}
export function drain(p,effort,food,water){
  if(!p.alive)return
  checkExhaustion(p)
  if(!p.alive)return
  spendEnergy(p,effort)
  p.full=clamp(p.full-food)
  p.water=clamp(p.water-water)
  p.health=clamp(p.health-(p.full?0:food*1.15)-(p.water?0:water*1.3)-(p.energy?0:Math.max(0,effort*.6)))
  if(!p.health)p.alive=false
}
export const openingMinute=9*60
export const morningMinute=s=>s.life?325:420
const foodPerPortion=42
const dailyMeals=3
export const mealShare=foodPerPortion/dailyMeals
export const waterPerPortion=46
export function daytimeNeeds(minutes){
  const hours=minutes/60
  return {food:hours*.85,water:hours*1.15}
}
export function feed(s,id,key){
  const p=s.people[id],item={food:['full',foodPerPortion],water:['water',waterPerPortion],med:['health',38]}[key]
  if(s.ending||!item||!members(s).includes(id)||s.stock[key]<1||p[item[0]]>=100)return false
  s.stock[key]--
  p[item[0]]=clamp(p[item[0]]+item[1])
  digest(p,key,item[1])
  return true
}
export function prepareTrader(s){
  const r=key=>draw(s.seed,'caravan',s.day,key)
  // A missed visit makes the next road opening certain.
  const visit=!s.missed&&r('arrival')>.63?null:{
    id:r('merchant')<.74?0:1,
    stock:Object.fromEntries(Object.keys(goods).filter(k=>k!=='cash').map(k=>[k,k==='clock'?1:2+Math.floor(6*r(k))]))
  }
  s.trader=visit
  s.missed=!visit
}
export function price(s,key,buy){
  const t=traders[s.trader?.id],rate=buy?(t?.offer===key?.76:1):(t?.want===key?.86:.54)
  return Math.round(goods[key].price*rate)
}
export function transact(s,key,buy){
  const t=s.trader
  if(typeof buy!=='boolean'||!t||!Object.hasOwn(t.stock,key)||!goods[key].price||s.ending)return false
  const n=price(s,key,buy)
  if(buy?(t.stock[key]<1||s.stock.cash<n):s.stock[key]<1)return false
  const delta=buy?1:-1
  t.stock[key]-=delta
  change(s,{[key]:delta,cash:-n*delta})
  return true
}
export function build(s,id){
  const plot=plots[id]
  if(!plot||s.land.includes(id)||!canPay(s,plot.cost)||s.ending)return false
  change(s,plot.cost,-1)
  s.land.push(id)
  return true
}
export function jobIssue(s,id,job){
  const p=s.people[id],j=jobs[job]
  if(!j||!members(s).includes(id)||s.ending)return 'absent'
  if(job==='isolate'&&(id==='zhou'||members(s).some(k=>k!==id&&s.people[k].job===job)))return 'cell'
  if(j.plot&&!s.land.includes(j.plot))return 'plot'
  if(job==='grow'&&s.life&&seasonOf(s)==='winter'&&ripeBed(s.life.garden)<0)return 'winter'
  if(j.skill&&!qualified(p,{[j.skill]:1}))return 'skill'
  if(!['rest','isolate'].includes(job)&&p.energy<18)return 'tired'
  return ''
}
export function assign(s,id,job){
  if(jobIssue(s,id,job))return false
  s.people[id].job=job
  return true
}
function hasPortion(s,id){
  const plan=s.life?.plan
  return (plan?.day==null||plan.day===s.day)&&plan?.portions?.includes(id)
}
function rationDue(s,id,key){
  const p=s.people[id]
  return p.rations&&(key==='water'?p.water<91:p.full<86&&!hasPortion(s,id))
}

// Count only the current ration queue. Pump yield, garden use and a
// possible nighttime incident have not settled yet.
export function rationShortfall(s,order){
  const team=members(s)
  const required=key=>team.filter(id=>(!order||nightSchedule(s,id,morningMinute(s),order)[key])&&rationDue(s,id,key)).length
  return missingGoods(s,{food:required('food'),water:required('water')})
}

// A partial serving can be eaten at a planned supper. Going straight
// to bed or declining that meal never completes it automatically.
function supper(s,id){
  const p=s.people[id],plan=s.life?.plan
  if(!hasPortion(s,id))return rationDue(s,id,'food')&&feed(s,id,'food')?dailyMeals:0
  const eaten=[s.life.supper,...(plan.meals??[])].filter(meal=>meal?.ate?.includes(id)).length
  if(!eaten||eaten>=dailyMeals)return 0
  const remaining=mealShare*(dailyMeals-eaten)
  p.full=clamp(p.full+remaining)
  digest(p,'food',remaining)
  return dailyMeals-eaten
}

export function overnight(s,order){
  const lines=[]
  const team=members(s)
  // Skipping to dawn covers the rest of the same day. Expedition effort
  // and extra food or drink taken voluntarily stay separate.
  const elapsed=s.minute-(s.day===1?openingMinute:morningMinute(s))
  const used=daytimeNeeds(Math.max(0,elapsed))
  // Producers run in dependency order so that water reaches the fields.
  for(const job of ['pump','grow','raise','cook']){
    const j=jobs[job]
    for(const id of team.filter(k=>s.people[k].job===job)){
      const p=s.people[id]
      if(p.awaitingEntry||s.life?.bedrooms?.sleepers?.[id]||jobIssue(s,id,job)||!canPay(s,j.cost||{})){lines.push({id,job,missed:true});continue}
      if(job==='grow'){
        const slot=nightSchedule(s,id,morningMinute(s),order)
        const valid=!order||order.day===s.day&&order.from===s.minute
        const source=valid&&slot.finish>slot.start&&gardenShift(s,id,slot.finish,seasonOf(s)==='winter')
        // Picking credits the same basket and stock as the daytime gesture.
        lines.push(source?{id,job,source,amount:{food:Number(source.action==='harvest')}}:{id,job,missed:true})
        continue
      }
      change(s,j.cost||{},-1)
      const amount=Object.fromEntries(Object.entries(j.yield).map(([k,n])=>[k,Math.max(1,Math.round(n*condition(p)))]))
      change(s,amount);lines.push({id,job,amount})
    }
  }
  s.lastNight={day:s.day,records:{}}
  for(const id of team){
    const p=s.people[id]
    const missed=lines.some(row=>row.id===id&&row.missed)
    const slot=nightSchedule(s,id,morningMinute(s),order,missed)
    const {minutes,from,mealAt,bedAt}=slot
    const work=slot.finish-slot.start
    const before=Math.max(0,Math.min(bedAt,mealAt)-from)
    nightNeeds(p,before,0)
    const ate=slot.food?supper(s,id):0
    const drank=!!(slot.water&&rationDue(s,id,'water')&&feed(s,id,'water'))
    s.lastNight.records[id]={...slot,ate,drank,missed}
    const effort=work>0?p.job==='watch'?22:14:0
    const recovery=68*energyLimit(p)/100*Math.min(1,minutes/480)
    drain(p,effort,foodPerPortion-used.food,waterPerPortion-used.water)
    if(p.alive){
      spendEnergy(p,-recovery)
      nightNeeds(p,bedAt-from-before,minutes)
      if(minutes&&p.full>26&&p.water>26)p.health=clamp(p.health+8*Math.min(1,minutes/480))
    }
    if(!p.alive)lines.push({id,starved:true})
    if(p.energy<18&&p.job!=='isolate')p.job='rest'
  }
  return lines
}
