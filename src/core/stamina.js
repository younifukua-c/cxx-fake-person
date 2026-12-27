// Energy is a short-term reserve. All actors pay the same cost per metre
// at the same gait. Training changes capacity and recovery, not the bill.
export const tenMetres=1250
export const energyReserve=1
export const jogCost=.68
export const sprintCost=8
export const fellingCost=16
const rates={walk:.075,stand:.26,sit:.82,recovery:1.35,sleep:1.06}

// Game balance anchors are a young adult at 20 and a veteran at 70.
// Keep professional skill levels separate from the physical benefit of
// training. The latter fades faster for sustained effort than for strength.
export function physicalCondition(years,job){
  const load=(Math.max(0,years-20)/50)**2
  function ability(key,decline){
    const training=(job.bonus[key]??0)/(1+load)
    return {training,delta:training-decline*load}
  }
  const strength=ability('strength',18),pace=ability('pace',12)
  const enduranceTraining=(job.endurance??0)/(1+2.5*load)-10*load+.38*strength.delta
  return {strength,pace,enduranceTraining}
}

// Keep the individual's untrained reserve independent of the age at
// creation. Changing the career or reloading must not bake in a second
// strength bonus. A manual endurance edit clears the previous overflow.
export function trainEndurance(stats,training){
  if(stats.endurance!=null){
    const previous=stats.enduranceTraining??0
    if(stats.baseEndurance==null||stats.trainingOverflow==null){
      stats.trainingOverflow??=0
      stats.baseEndurance=stats.endurance+stats.trainingOverflow-previous
    }
    if(training!==previous){
      const raw=stats.baseEndurance+training
      stats.endurance=Math.max(0,Math.min(100,raw))
      stats.trainingOverflow=raw-stats.endurance
    }
  }
  stats.enduranceTraining=training
}

// Ease towards the reserve floor instead of flattening out in old age.
export function capacity(stats){
  const {strength=50,endurance=50}=stats
  const raw=100+(strength-50)*.5+(endurance-50)*.94
  return raw>=90?raw:80+10/(1+(90-raw)/10)
}
export const energyLimit=stats=>Math.round(capacity(stats))

export function capEnergy(stats){
  stats.energy=Math.min(energyLimit(stats),Math.max(0,stats.energy))
}

// Sleep follows world minutes (including naps and skipped nights).
// The other rates use movement seconds, including simulation speed.
export function regain(stats,activity,elapsed){
  if(stats.alive===false||!(stats.energy>0)||!(elapsed>0))return
  const reserve=capacity(stats)
  const fuel=Math.max(0,Math.min(stats.water??100,stats.full??100,35))/35
  const rate=rates[activity]*(reserve/100)*(.7+.3*fuel)
  stats.energy=Math.min(Math.round(reserve),stats.energy+elapsed*rate)
}
