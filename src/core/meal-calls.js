import lines from '../stories/meal-calls.json' with {type:'json'}
import {draw} from './random.js'
import {samePlace} from './grounds.js'
import {audible,distance,present,remember,sound,witness} from './recollections.js'
import {disposition} from './relationships.js'

// Times are on the household clock. A cook can remember someone who has
// just walked out of view, without knowing where they are now.
const leadMinutes=12, recentMinutes=15, replyDelay=6
const byKitchen=[744,476],towardDoor=[1123,678]
const roll=(s,m,p,key)=>draw(s.seed,'meal-call',s.day,m.name,p.id,key)
const freeToSpeak=p=>present(p)&&!p.focus&&!p.exchange&&!p.active&&!p.signal&&!p.reserved&&!p.holding&&!p.rising
const wantsFood=(s,p)=>s.people[p.id].full<40
const familiar=(a,b)=>a.nature.ties[b.id]||b.nature.ties[a.id]
function say(s,w,m,from,key,type='call'){
  const variants=lines[key]
  const text=variants[Math.floor(roll(s,m,from,key)*variants.length)]
    .replace('{dish}',m.dish).replace('{meal}',m.name)
  const event=sound(s,w,type,from,text,from.id)
  remember(s,from.id,from.id,'我说「'+text+'」','self')
  return event
}

function nearby(cook,p){
  if(!present(p)||!samePlace(cook,p))return false
  if(distance(cook,p)<240||witness(cook,p))return true
  const type=p.walking?'steps':p.exchange?'call':p.task
  if(['steps','call','clean','dishes','cut','stir','serve'].includes(type)&&
     audible(cook,{type,x:p.x,y:p.y,zone:p.zone})>.12)return true
  // Within the living area, expect familiar residents even when facing the stove.
  return familiar(cook,p)&&distance(cook,p)<650
}
function audience(s,m,cook,team){
  const history=m.calls.near
  return team.filter(p=>{
    if(p===cook||!present(p))return false
    if(nearby(cook,p))history[p.id]=s.minute
    return s.minute-history[p.id]<=recentMinutes
  })
}

export function watchPot(s,w,m,cook,team,free){
  const remaining=m.began+m.minutes-s.minute
  if(remaining>leadMinutes)return
  const calls=m.calls??={near:{}}
  const others=audience(s,m,cook,team)
  // A cook can call the household across an open room without knowing
  // everyone's position. Only someone who actually heard it can reply.
  const canReply=p=>p!==cook&&present(p)&&samePlace(p,cook)&&
    audible(cook,{type:'call',x:p.x,y:p.y,zone:p.zone})>.12
  for(const p of team)if(!others.includes(p)&&canReply(p)&&
    (familiar(cook,p)||calls.soon?.heard.includes(p.id)))others.push(p)
  if(!others.length||!freeToSpeak(cook))return
  if(remaining>0){
    const {talk,family}=cook.nature
    if(!calls.soon&&(others.some(p=>p.walking||family>=80&&cook.nature.ties[p.id]==='child')||
      roll(s,m,cook,'warn')<(family+talk)/205)){
      const {at,heard}=say(s,w,m,cook,talk<40?'shortSoon':'soon')
      calls.soon={at,heard}
      // An idle listener can drift over and wait. Don't pull anyone off a
      // seat, away from a conversation or out of the yard mid-errand.
      const waiting=free.filter(p=>p!==cook&&heard.includes(p.id)&&freeToSpeak(p)&&
        !p.seat&&samePlace(p,cook)&&distance(cook,p)<700&&
        (p.dailyTarget==='door-yard'||!p.walking&&['rest','warm','look','idle'].includes(p.task)))
        .sort((a,b)=>s.people[a.id].full-s.people[b.id].full)[0]
      if(waiting)calls.waiting=waiting.id
    }
    return
  }
  // Hand the errand to a willing resident within speaking distance. The
  // player remains in control, even if they offered to carry the dish.
  if(calls.helper||others.length<2||calls.soon&&s.minute-calls.soon.at<replyDelay)return
  const hungry=wantsFood(s,cook)
  if(!hungry&&(m.volunteer||roll(s,m,cook,'delegate')>.35))return
  // Someone already walking over in response to this meal can answer on the way.
  const approaching=p=>p.id===calls.waiting&&p.dailyTarget==='wait-'+m.name
  const helper=others.filter(p=>free.includes(p)&&freeToSpeak(p)&&(!p.walking||approaching(p))&&!p.seat&&
    !wantsFood(s,p)&&canReply(p)&&(distance(cook,p)<480||calls.soon?.heard.includes(p.id))&&
    p.nature.morality+p.nature.family+disposition(s,p,cook)>=80)
    .sort((a,b)=>distance(cook,a)-distance(cook,b))[0]
  if(!helper)return
  const event=say(s,w,m,cook,hungry?'hungry':'ask')
  if(event.heard.includes(helper.id))calls.helper={id:helper.id,asked:s.minute}
}

// Travel to the hall side of the kitchen using the same pathfinder as
// ordinary errands. If interrupted the cook will make the call instead.
export function relayMeal(s,w,m,cook,free,go){
  const request=m.calls?.helper
  if(!request){
    const p=w.people[m.calls?.waiting]?.person
    if(!p||!free.includes(p)||!freeToSpeak(p)||!samePlace(p,cook)||p===cook||p.seat)return
    go(w,w.people[p.id],'hall','wait-'+m.name,byKitchen,'rest',-1.7,'在厨房旁等开饭')
    return p
  }
  const p=w.people[request.id]?.person
  if(!free.includes(p)||!freeToSpeak(p)||p===cook||!samePlace(p,cook)){
    request.cancelled=true
    return
  }
  if(request.cancelled)return
  if(!request.accepted){
    if(s.minute-request.asked<replyDelay)return p
    say(s,w,m,p,'agree')
    request.accepted=true
  }
  go(w,w.people[p.id],'hall','call-'+m.name,towardDoor,'watch',.55,'帮忙叫大家吃饭')
  return p
}

export function announceMeal(s,w,m,cook,team,free){
  const calls=m.calls??={near:{}}
  if(calls.served)return
  calls.served=true
  const helper=calls.helper
  const other=w.people[helper?.id]?.person
  const relay=helper?.accepted&&!helper.cancelled&&free.includes(other)&&freeToSpeak(other)&&other.zone==='hall'
  const caller=relay?other:cook
  if(!present(caller)||caller.zone!=='hall'||caller.focus||caller.exchange)return
  if(!audience(s,m,caller,team).length)return
  const {heard,at}=say(s,w,m,caller,relay?'relay':'ready','meal')
  calls.ready={from:caller.id,heard,at}
}

export function answerMeal(s,w,m,free){
  const call=m.calls?.ready
  if(!call||call.answered||s.minute-call.at<replyDelay)return
  call.answered=true
  const speaker=w.people[call.from]?.person
  if(!present(speaker)||s.minute-call.at>replyDelay+3)return
  const listener=free.filter(p=>p!==speaker&&p.id!==m.cook&&p.id!==m.lift?.who&&
    call.heard.includes(p.id)&&freeToSpeak(p)&&samePlace(p,speaker)&&
    (familiar(speaker,p)||p.nature.talk>=50))
    .sort((a,b)=>distance(a,speaker)-distance(b,speaker))[0]
  if(listener)say(s,w,m,listener,['clean','tend','inspect'].includes(listener.task)?'later':'reply')
}

export function headsToMeal(s,m,p){
  if(!m.calls||p.id===m.cook||p.id===m.lift?.who||m.ate.includes(p.id))return true
  const {ready,soon}=m.calls
  if(ready?.heard.includes(p.id)){
    const delay=ready.from===p.id||wantsFood(s,p)?0:1+roll(s,m,p,'respond')*3
    return s.minute>=ready.at+delay
  }
  // A missed call does not reveal the instant the food reaches the table.
  // Return on the expected mealtime instead, sooner if warned or hungry.
  const expected=m.began+m.minutes
  const wait=soon?.heard.includes(p.id)||wantsFood(s,p)?10:24
  return s.minute>=expected+wait+roll(s,m,p,'return')*6
}
