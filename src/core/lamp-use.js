import {depth} from './country-space.js'
import {feet} from './walk-plane.js'

// Measure the operator and switch on the same floor, including the counter
// offsets. A nearby person on the other side of the wall cannot operate it.
export function lampReachable(light,p){
  if(p.private||p.absent||p.zone!==light.zone)return false
  if(light.stand){
    const [x,y]=light.stand
    if(Math.hypot(p.x-x,(p.y-y)/depth)>48)return false
  }
  return Math.hypot(p.x-light.x,(feet(p)-feet(light))/depth)<=light.reach
}

// A kitchen task starts only after the family member reaches the counter.
// Keep the same light through the short shuffle between sink and stove.
const work=new Set(['cut','stir','dishes','wash'])
function usingCounter(p,light){
  if(p.absent||p.private||p.zone!==light.zone||!p.daily)return false
  if(p.x<600||p.x>947||p.y>265||p.y<150)return false
  if(p.walking)return light.on&&/^(?:cut|stir|dishes|help)-/.test(p.dailyTarget)
  return work.has(p.task)
}

// Only an occupied toilet has a presence switch. A person queued at its
// entrance, a house guest walking by or a camera cut cannot trigger it.
export function lightWanted(light,life,people,darkness){
  if(!life)return true
  const manual=life.switches?.[light.id]
  if(typeof manual==='boolean')return manual
  if(light.candle)return false
  if(light.washroom){
    const id=life.plan?.[light.zone==='yard'?'using':'indoor']?.id
    return !!id&&people.some(p=>p.id===id&&!p.absent&&p.zone===light.zone)
  }
  if(!light.kitchen||darkness<(light.on?.48:.54))return false
  return people.some(p=>usingCounter(p,light))
}
