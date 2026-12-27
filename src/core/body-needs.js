import {draw} from './random.js'
import {capacity,energyLimit,regain} from './stamina.js'

// These are simulation points, not medical measurements. Save only the
// accumulated pressures and the part of a meal or drink still in transit.
const points=n=>Math.max(0,Math.min(100,n))
const relative=(value,start)=>points((value-start)*100/(100-start))/100
export const toiletThreshold=stats=>Math.round(24+67*((stats.tolerance??50)/100)**.65)

export function initNeeds(s,p){
  const stats=s.people[p.id]
  const personal=key=>draw(s.seed,'body-needs',p.id,key)
  const n=p.nature
  const fit=p.profile.personality.fitness??1
  if(stats.endurance==null){
    // Keep the original personal draw. Its spread should not overwhelm
    // the difference between a rested veteran and an untrained adult.
    stats.baseEndurance=Math.round(50+(fit-1)*90+personal('effort')*5)
    const trained=stats.baseEndurance+(stats.enduranceTraining??0)
    stats.endurance=points(trained)
    stats.trainingOverflow=trained-stats.endurance
    // At character creation the initial percentage becomes actual points.
    stats.energy=Math.round(stats.energy*energyLimit(stats)/100)
  }
  stats.tolerance??=points(Math.round(14+n.willpower*.59-n.caution*.12+personal('wait')*26))
  stats.sleepiness??=points(Math.round(Math.max(0,s.minute-325)*.062+personal('sleep')*10))
  stats.fatigue??=Math.round(5+personal('tired')*10)
  stats.cleanliness??=Math.round(77+personal('clean')*17)
  stats.bladder??=Math.round(12+personal('liquid')*22)
  stats.bowel??=Math.round(9+personal('food')*19)
  p.needsPace=p.pace
  p.drowsiness=relative(stats.sleepiness,54)
}

// Intake follows the completed sip or portion, not the UI command or
// changes in a debug meter. Several small drinks can still add up.
export function digest(stats,kind,amount){
  if(stats.bladder==null||amount<=0)return
  if(kind==='water')stats.liquidLoad=points((stats.liquidLoad??0)+amount*.52)
  if(kind==='food')stats.foodLoad=points((stats.foodLoad??0)+amount*.44)
}

function metabolism(stats,minutes,asleep){
  const liquid=(stats.liquidLoad??0)*-Math.expm1(-minutes/44)
  const food=(stats.foodLoad??0)*-Math.expm1(-minutes/178)
  if(liquid)stats.liquidLoad-=liquid
  if(food)stats.foodLoad-=food
  const rate=.075+.072*stats.water/100
  stats.bladder=points(stats.bladder+liquid+minutes*rate*(asleep?.48:1))
  stats.bowel=points(stats.bowel+food+minutes*(.022+.015*stats.full/100))
  stats.sleepiness=points(stats.sleepiness+minutes*(asleep?-.205:.072))
  stats.cleanliness=points(stats.cleanliness-minutes*(asleep?.004:.014))
}

export function nightNeeds(stats,awake,asleep){
  if(stats.sleepiness==null)return
  delete stats.restIntent
  if(awake>0)metabolism(stats,awake,false)
  if(asleep>0)metabolism(stats,asleep,true)
  stats.fatigue=points(stats.fatigue+awake*14/360-asleep*80/480)
}

export function exertBody(stats,cost){
  if(stats.fatigue==null||cost<=0)return
  stats.fatigue=points(stats.fatigue+cost*(1.31-.008*stats.endurance))
  stats.cleanliness=points(stats.cleanliness-cost*.29)
}

// The clock drives digestion and sleep. Locomotion and physical recovery
// use simulation seconds just like the existing running and seating costs.
export function advanceNeeds(s,residents,dt){
  const minutes=Math.max(0,s.minute-(s.life.bodyMinute??s.minute))
  s.life.bodyMinute=s.minute
  // Map travel temporarily removes the crew from the house. They still
  // digest their meals, but cannot rest on a chair or queue back at home.
  if(minutes>0)for(const id in s.people){
    const stats=s.people[id]
    if(stats.home&&stats.alive&&!residents.some(p=>p.id===id))metabolism(stats,minutes,false)
  }
  const {plan}=s.life
  for(const p of residents){
    const stats=s.people[p.id]
    // Both a closed bathroom door and sleeping hide the actor from view.
    const inBathroom=plan.indoor?.id===p.id||plan.primary?.id===p.id||plan.using?.id===p.id
    const asleep=!!p.bed||s.day>1&&p.private&&!inBathroom&&s.minute<plan.wake[p.id]
    const sitting=p.seat&&p.gait?.seat>=.99&&!p.walking&&!p.active
    const dozing=sitting&&p.dailyTarget==='doze'&&p.task==='rest'&&!p.focus
    const floorDistance=Math.max(0,p.pace-p.needsPace)
    p.needsPace=p.pace
    if(minutes>0)metabolism(stats,minutes,asleep||dozing)
    p.drowsiness=relative(stats.sleepiness,54)
    // Muscle fatigue and short-term energy recover with the same fitness
    // advantage. Sleep pressure still follows time, not athletic ability.
    const recovery=capacity(stats)/100
    if(asleep){
      const slept=p.bed&&!p.bed.wakeDay?Math.min(minutes,Math.max(0,s.minute-(p.bed.at??0))):minutes
      regain(stats,'sleep',slept)
      stats.fatigue=points(stats.fatigue-slept*.35*recovery)
    }else if(p.recovery?.weight===1){
      // At the energy reserve even someone holding a bowl must recover.
      stats.fatigue=points(stats.fatigue-3.2*dt*recovery)
    }else if(floorDistance>0){
      const outdoors=p.zone==='yard'
      // Running already adds fatigue when its distance is paid. A change
      // back to an easy walk lets breathing and muscle fatigue settle.
      if(!p.runTravel&&!p.sprintTravel&&!p.running&&!p.feedCarry&&!p.serving)
        stats.fatigue=points(stats.fatigue-.035*dt*recovery)
      stats.cleanliness=points(stats.cleanliness-floorDistance*(outdoors?.00053:.00009))
    }else if(!p.walking&&!p.active&&!p.serving&&!p.holding&&!p.fishing){
      const rate=sitting?2.1:p.task==='rest'?.63:.09
      stats.fatigue=points(stats.fatigue-rate*dt*recovery)
    }
  }
}
