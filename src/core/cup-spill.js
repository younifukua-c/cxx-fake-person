import {depth} from './country-space.js'
import {feet} from './walk-plane.js'
import {cupSize} from './cup-sources.js'

const marksLimit=12
const reboundSeconds=.24
const pickupMinutes=18
const reach=210

// A deliberate landing is still in use while its owner is beside it.
// Keep housekeeping available for other jobs, and never renew on load.
export function allowPickup(s,cup){
  cup.pickupUntil=s.day*1440+s.minute+pickupMinutes
}

export function releaseDistantCups(s,world){
  for(const c of s.life.drinking.cups){
    if(c.pickupUntil==null)continue
    const p=world.people[c.by]?.person
    if(!p||p.zone!==c.zone||s.day*1440+s.minute>=c.pickupUntil||
      Math.hypot(p.x-c.x,(feet(p)-c.y)/depth)>reach)delete c.pickupUntil
  }
}

// Save the settled cup and the water separately. Only the live flight owns
// the release and bounce timeline, so loading never repeats a splash.
export function spillCup(s,cup,flight){
  allowPickup(s,cup)
  const {x,y,zone,ml,source,waterKind}=cup
  const {start}=flight
  cup.fallenYaw=Math.atan2(x-start.x,(y-start.y)/depth)
  flight.travel=flight.duration
  flight.duration+=reboundSeconds
  flight.clean=!cup.dirty
  if(ml>0){
    const state=s.life.drinking
    const marks=state.spills??=[]
    const id=state.spillNumber=(state.spillNumber??0)+1
    flight.spill={id,cupId:cup.id,x,y,zone,ml,source,waterKind,day:s.day,minute:s.minute}
    marks.push(flight.spill)
    if(marks.length>marksLimit)marks.shift()
  }
  Object.assign(cup,{dirty:true,user:null,ml:0})
  for(const key of ['source','waterKind','drawnDay','drawnMinute','height','noticed'])delete cup[key]
}

// Use the estate clock, including nights and time spent away from the room.
export function wetness(mark,day=mark.day,minute=mark.minute){
  const elapsed=(day-mark.day)*1440+minute-mark.minute
  const minutes=20+(mark.zone==='hall'?24:12)*mark.ml/cupSize
  return Math.max(0,1-Math.max(0,elapsed)/minutes)
}
export function drySpills(s){
  const {spills}=s.life.drinking
  for(let i=spills.length-1;i>=0;i--){
    if(!wetness(spills[i],s.day,s.minute))spills.splice(i,1)
  }
}
