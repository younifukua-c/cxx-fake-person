// Energy is a short-term reserve. All actors pay the same cost per metre
// at the same gait. Training changes capacity and recovery, not the bill.
export const tenMetres=1250
export const energyReserve=1
export const jogCost=.68
export const sprintCost=8
export const fellingCost=16
const rates={walk:.075,stand:.26,sit:.82,recovery:1.35,sleep:1.06}

export function energyLimit(stats){
  const {strength=50,endurance=50}=stats
  return Math.max(80,Math.round(100+(strength-50)*.5+(endurance-50)*.94))
}

export function capEnergy(stats){
  stats.energy=Math.min(energyLimit(stats),Math.max(0,stats.energy))
}

// Sleep follows world minutes (including naps and skipped nights).
// The other rates use movement seconds, including simulation speed.
export function regain(stats,activity,elapsed){
  if(stats.alive===false||!(stats.energy>0)||!(elapsed>0))return
  const limit=energyLimit(stats)
  const fuel=Math.max(0,Math.min(stats.water??100,stats.full??100,35))/35
  const rate=rates[activity]*(limit/100)*(.7+.3*fuel)
  stats.energy=Math.min(limit,stats.energy+elapsed*rate)
}
