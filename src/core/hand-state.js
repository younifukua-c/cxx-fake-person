// Independent of rooms and fixtures so that orchard generation can consult it.
export const handsBusy=p=>!!(p?.houseCarry||p?.feedCarry||p?.cupId||p?.cupMotion||p?.holding||p?.transfer||p?.serving||
  p?.heatGear||p?.fishing||p?.active?.task==='eat'||p?.active?.task==='drink')

export const handActionReady=(s,p)=>!!(s?.life&&!s.ending&&p?.id&&!p.active&&!p.absent&&!p.private&&!p.recovery&&
  !p.bed&&!p.jump&&!p.rising&&!p.transfer&&s.people?.[p.id]?.alive!==false)

// A worn coat leaves both hands free. Folded gear and jars still occupy them.
export function canTakeLoose(s,p){
  if(!handActionReady(s,p)||handsBusy(p))return false
  const {pantry,gear}=s.life
  return !pantry?.held&&!gear?.flashlight?.held&&!gear?.umbrella?.held&&!(gear?.raincoat?.held&&!gear.raincoat.on)
}

// A flying object has left the hand but cannot yet be claimed at its landing.
const airborne=new WeakMap()
export const flightOf=item=>item&&airborne.get(item)
export function recordFlight(item,flight){
  if(flight)airborne.set(item,flight)
  else airborne.delete(item)
}
