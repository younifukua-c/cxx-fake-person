import {seats} from './furniture.js'
import {level,porch,stops,feet} from './room.js'
import {eventLoop} from './events.js'
import {human} from './humans.js'
import {night} from './catalog.js'
import {atGate,yard,entryLane,samePlace,door,enterZone} from './grounds.js'
import {canMeet} from './conversation.js'
import {endTalk} from './small-talk.js'

// Human modelling pass. Apply at new-game creation only, before any
// scatter. Keep authored probabilities, replay fixtures and saves intact.
export function newHousehold(seed,classic=false){
  const roles={}
  for(const slot of Object.keys(night.cast)){
    if(night.humanOnly||(!classic&&slot==='zhou'))roles[slot]={traits:[]}
  }
  return household(seed,roles)
}

export function household(seed=0,roles={}){
  const people={},all=[]
  for(const slot of Object.keys(night.cast)){
    const start=slot==='zhou'?{start:stops.visitor,heading:-.52}:{}
    people[slot]=human(slot,{seed,...start,...roles[slot],area:slot==='gu'?porch:level,occupants:all})
    all.push(people[slot].person)
  }
  const player=people.zhou
  const events=eventLoop(seed,people)
  for(const p of all)p.onComplete=effects=>events.apply(effects,p.id)
  function escort(){
    const guest=people.gu,p=guest.person
    if(!p.arriving||p.absent||p.focus||p.walking)return
    if(p.arriving==='gate'){
      if(Math.hypot(p.x-1200,p.y-458)>3){
        guest.go([1200,458])
        return
      }
      guest.relocate(yard,'yard',[p.x,p.y],p.heading)
      p.arriving='porch'
    }
    if(Math.hypot(p.x-door.yard[0],p.y-door.yard[1])>2){
      guest.go(door.yard)
      return
    }
    if(!enterZone({all},guest,'hall'))return
    p.daily=false
    delete p.arriving
    p.dailyLabel=''
    guest.changeRoutine(p.profile.afterAdmission,level)
  }
  function tick(dt,step,otherStep){
    const slices=Math.ceil(dt/(1/90))
    for(let i=0;i<slices;i++){
      if(people.gu.person.arriving)escort()
      for(const h of Object.values(people))if(!h.person.absent)h.tick(dt/slices,h===player?step:otherStep)
    }
  }
  function pick(x,y){
    return all.filter(p=>p!==player.person&&!p.absent&&!p.private&&!(p.visibility<.42)).sort((a,b)=>b.y-a.y)
      .filter(p=>samePlace(player.person,p)||player.person.zone==='yard'&&p.zone==='outside')
      .find(p=>Math.abs(p.x-x)<44&&y>feet(p)-p.height*.94&&y<feet(p)+10)
  }
  function admit(){
    const guest=people.gu.person
    const state=guest.memory.state
    if(state.admitted||!state.asked.has('sign')||state.over)return false
    state.admitted=true
    if(guest.zone==='outside'){
      people.gu.relocate(entryLane,'yard',[guest.x,guest.y],guest.heading)
      guest.arriving='gate'
      guest.daily=true
      guest.dailyLabel='跟着进屋'
      return true
    }
    if(guest.profile.afterAdmission?.length)people.gu.changeRoutine(guest.profile.afterAdmission,level)
    return true
  }
  function approach(id,done,cancel=()=>{},speaking=false,retries=4){
    const other=people[id],who=other.person
    if(who.absent||who.private||player.person.private)return cancel()
    if(who.zone==='outside'){
      if(atGate(player.person)){
        player.stop()
        player.face(who);other.attend(player.person,6)
        done()
      }else cancel()
      return
    }
    if(!samePlace(player.person,who))return cancel()
    if(speaking&&(who.serving||player.person.serving))return cancel('busy')
    const arrive=()=>{
      if(!canMeet(player.person,who)){
        if(retries)return approach(id,done,cancel,speaking,retries-1)
        return cancel()
      }
      player.face(who)
      // Even if the speaker needed to move into range, a short remark
      // doesn't take the listener off a route or an activity.
      if(speaking){
        if(who.exchange)return cancel('busy')
        done()
        return
      }
      endTalk({people,player},who)
      // A resident may have just resumed walking after a chat. Stop at
      // speaking distance even if the normal attention delay hasn't elapsed.
      other.attend(player.person,6)
      if(who.walking)other.stop()
      done()
    }
    const outside=id==='gu'&&!who.memory.state.admitted
    const seat=seats[who.seat]
    const distance=seat?Math.hypot(seat.approach[0]-player.person.x,seat.approach[1]-player.person.y):
      outside?Math.hypot(stops.visitor[0]-player.person.x,stops.visitor[1]-player.person.y):
      Math.hypot(who.x-player.person.x,who.y-player.person.y)
    // A question already within earshot needs no second walk to a chair.
    // Observation and hand-offs still use their original contact points.
    if((speaking||distance<(outside||seat?26:165))&&canMeet(player.person,who)){
      player.stop();arrive();return
    }
    const point=who.zone==='yard'?yard.nearest([who.x-76,who.y+18]):seat?seat.approach:outside?stops.visitor:
      who.y<260&&who.x<805?stops.mother:
      level.nearest([who.x+(who.x<850?81:-81),who.y+26])
    player.go(point,arrive)
  }
  return {people,all,player,tick,pick,admit,approach,seed,events}
}
