import {jogCost,sprintCost,tenMetres,regain} from './stamina.js'
import {checkExhaustion,condition,energyReserve,spendEnergy} from './provisions.js'
import {smooth} from './gait.js'
import {recordChange} from './relationships.js'
import {leaveQueue} from './washroom.js'
import {endTalk} from './small-talk.js'
import {seats} from './furniture.js'

export const recoverAt=15
export {tenMetres}
const settle=.28,lower=1.04,rise=1.18
const tooTiredToRun=stats=>stats.fatigue>=86

// Carry the same decision through the walk and the seated pause. A worker
// does not change seats every time the fatigue meter crosses a threshold.
export function restBreak(w,p,stats,id,go){
  // A save retains the reason for the break, never the chair's route or
  // completion callback. Recheck availability on every new approach.
  const previous=p.dailyTarget??stats.restIntent
  const sleepy=stats.sleepiness>=91||previous==='doze'&&stats.sleepiness>80
  const tired=stats.fatigue>=76||previous==='rest-legs'&&stats.fatigue>39
  const h=w.people[p.id],chair=seats[id]
  if(!(sleepy||tired)||!h.available(id)){
    if(stats.restIntent)delete stats.restIntent
    return false
  }
  stats.restIntent=sleepy?'doze':'rest-legs'
  go(w,h,'hall',stats.restIntent,chair.at,'rest',chair.face,sleepy?'坐下打盹':'坐下歇脚',id)
  return true
}

// Resolve affects the point at which a runner backs off, never the hard limit.
export function fatigueOnset(p,stats){
  const {willpower=50,caution=50}=p.nature||{}
  return Math.round(42+(50-willpower)*.24+(caution-50)*.1+(stats.strain??0)*.08)
}
export const walkAt=(p,stats)=>Math.round(fatigueOnset(p,stats)*.23)
export function hurry(s,p,fast=false){
  const stats=s.people[p.id]
  const minimum=p.running?walkAt(p,stats):Math.max(recoverAt,walkAt(p,stats))
  if(!stats.alive||stats.recovery||stats.energy<=minimum||tooTiredToRun(stats)||!p.walking)return false
  if(p.running&&!!p.sprinting===fast)return false
  p.running=true
  p.sprinting=fast
  return true
}
function settleCost(s,p,stats){
  const cost=((p.runTravel||0)*jogCost+(p.sprintTravel||0)*sprintCost)/tenMetres
  p.runTravel=p.sprintTravel=0
  if(cost){
    p.runStart??=Math.round(stats.energy)
    spendEnergy(stats,cost)
  }
  if(stats.energy<=walkAt(p,stats)||tooTiredToRun(stats))p.running=false
  if(!p.running)p.sprinting=false
  if(p.runStart!=null&&!p.running){
    const to=Math.round(stats.energy)
    if(to!==p.runStart)recordChange(s,p,'rush',[{key:'energy',from:p.runStart,to}])
    delete p.runStart
  }
  return cost
}
function rest(p,stats,dt,spent){
  const r=stats.recovery
  if(!r){
    if(spent||p.running||p.active||p.bed||p.private||p.rising||p.transfer||
        p.holding||p.serving||p.feedCarry||p.fishing||p.housework||p.jump)return
    if(p.walking)regain(stats,'walk',dt)
    else if(p.seat){
      if(p.gait?.seat>=.99)regain(stats,'sit',dt)
    }else regain(stats,'stand',dt)
    return
  }
  r.elapsed+=dt
  if(r.rising==null){
    r.weight=smooth(settle,settle+lower,r.elapsed)
    if(r.weight===1){
      regain(stats,'recovery',dt)
      if(stats.energy>=recoverAt&&(stats.fatigue??0)<=64)r.rising=0
    }
  }else{
    r.rising+=dt
    r.weight=1-smooth(0,rise,r.rising)
    if(r.rising>=rise){
      delete p.recovery
      delete stats.recovery
    }
  }
}
export function exertion(s,w,p,dt){
  const stats=s.people[p.id]
  checkExhaustion(stats)
  if(!stats.alive){w.people[p.id].stop();p.absent=true;return}
  const paid=settleCost(s,p,stats)
  const canStop=!p.holding&&!p.feedCarry&&!p.doorAction&&!p.arriving&&!p.seat&&!p.focus&&!p.exchange&&
    !p.reserved&&!p.reaction&&!(s.day===1&&p.daily)
  const spent=stats.energy<=energyReserve||stats.fatigue>=97&&canStop
  if(spent&&!stats.recovery&&!p.private&&!p.rising&&!p.active&&!p.transfer&&!p.serving&&!p.cupMotion){
    leaveQueue(s.life.plan,p.id)
    endTalk(w,p)
    w.people[p.id].stop()
    p.target=p.heading
    p.recovery=stats.recovery={elapsed:0,weight:0}
  }
  rest(p,stats,dt,paid)
  p.condition=condition(stats)
  const onset=fatigueOnset(p,stats)
  p.fatigue=Math.max(1-smooth(energyReserve,onset,stats.energy),smooth(38,96,stats.fatigue??0))
  const effort=Math.min(1,p.speed/300)
  const demand=p.recovery?1-.57*smooth(1,recoverAt,stats.energy):
    Math.max((p.sprinting?.94:p.running?.54:.2)*effort,p.fatigue*.8,.9*(1-smooth(1,onset+15,stats.energy))*(p.seat?.52:1))
  const wind=p.wind??0
  p.wind=wind+(demand-wind)*(1-Math.exp(-dt*(demand>wind?1.75:.49)))
  p.breathPhase=((p.breathPhase||0)+dt*(1.85+p.wind*3.8))%(Math.PI*2)
}
