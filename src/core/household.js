import {furniture} from './furniture.js'
import {level,porch,stops,feet} from './room.js'
import {eventLoop} from './events.js'
import {human} from './humans.js'
import {night} from './catalog.js'

export function household(seed=0,roles={}){
  const people={}
  for(const slot of Object.keys(night.cast)){
    const start=slot==='zhou'?{start:stops.visitor,heading:-.52}:{}
    people[slot]=human(slot,{seed,...start,...roles[slot],area:slot==='gu'?porch:level})
  }
  const player=people.zhou
  const all=Object.values(people).map(h=>h.person)
  const events=eventLoop(seed,people)
  for(const p of all)p.onComplete=effects=>events.apply(effects,p.id)
  function tick(dt,step){
    const slices=Math.ceil(dt/(1/90))
    for(let i=0;i<slices;i++){
      for(const h of Object.values(people))if(!h.person.absent)h.tick(dt/slices,h===player?step:null)
    }
  }
  function pick(x,y){
    return all.filter(p=>p!==player.person&&!p.absent&&!(p.visibility<.42)).sort((a,b)=>b.y-a.y)
      .find(p=>Math.abs(p.x-x)<44&&y>feet(p)-p.height*.94&&y<feet(p)+10)
  }
  function admit(){
    const guest=people.gu.person
    const state=guest.memory.state
    if(state.admitted||!state.asked.has('sign')||state.over)return false
    state.admitted=true
    if(guest.profile.afterAdmission?.length)people.gu.changeRoutine(guest.profile.afterAdmission,level)
    return true
  }
  function approach(id,done){
    const other=people[id],who=other.person
    other.attend(player.person,10)
    const arrive=()=>{
      player.face(who)
      other.attend(player.person,6)
      done()
    }
    const outside=id==='gu'&&!who.memory.state.admitted
    const seat=furniture[who.seat]?.seat
    const distance=seat?Math.hypot(seat.approach[0]-player.person.x,seat.approach[1]-player.person.y):
      outside?Math.hypot(stops.visitor[0]-player.person.x,stops.visitor[1]-player.person.y):
      Math.hypot(who.x-player.person.x,who.y-player.person.y)
    if(distance<(outside||seat?26:165)){
      player.stop();arrive();return
    }
    const point=seat?seat.approach:outside?stops.visitor:
      who.id==='mom'&&who.y<260?stops.mother:
      level.nearest([who.x+(who.x<850?81:-81),who.y+26])
    player.go(point,arrive)
  }
  return {people,all,player,tick,pick,admit,approach,seed,events}
}
