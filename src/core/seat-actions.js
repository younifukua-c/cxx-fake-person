import {seats} from './furniture.js'

// The approach is for a listener. Only the occupant uses the clear strip
// from the entry to the planted feet. During a rise the seat stays reserved
// geometrically until both feet support the body again.
const sitSeconds=.74,standSeconds=.54,settleSeconds=.15
export function sit(p,job){
  p.seatGoal=null
  p.seat=job.seat
  p.seatTask=job.seat?job.action:null
  p.seatContact=seats[job.seat]
  p.rising=0
}

export function stand(p){
  if(!p.seat)return
  p.seat=null
  p.gaze=null
  p.rising=standSeconds+settleSeconds
}

export function advanceSeat(p,dt){
  const g=p.gait
  g.seatPhase=Math.max(0,Math.min(1,g.seatPhase+dt*(p.seat?1/sitSeconds:-1/standSeconds)))
  g.seat=g.seatPhase*g.seatPhase*(3-2*g.seatPhase)
  if(!p.rising)return
  p.rising=Math.max(0,p.rising-dt)
  if(!p.rising){
    p.seatTask=null
    p.seatContact=null
  }
}

export function seatPath(p,job){
  const exit=p.seatContact?.entry,entry=seats[job?.seat]?.entry
  return exit===entry?[]:[exit,entry].filter(Boolean)
}
