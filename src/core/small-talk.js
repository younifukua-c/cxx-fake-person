import topics from '../stories/small-talk.json' with {type:'json'}
import {draw} from './random.js'
import {samePlace} from './grounds.js'
import {distance,present,chat,remember,witness} from './recollections.js'
import {nameOf} from './nature.js'
import {affinity,bondFor,adjust,disposition} from './relationships.js'
import {inEarshot,nearbyRemarks} from './nearby-speech.js'
export {affinity}

const pair=(a,b)=>[a.id,b.id].sort().join('/')
const connected=(a,b)=>present(a)&&present(b)&&samePlace(a,b)&&distance(a,b)<=250
const available=p=>!p.recovery&&!p.reserved&&!p.walking&&!p.active&&!p.rising&&!p.signal&&!p.gesture&&!p.exchange

function topic(s,a,b,exclude=[]){
  const bond=bondFor(s,a,b)
  const choices=topics.map((_,i)=>i).filter(i=>!bond.recent.includes(i)&&!exclude.includes(i))
  return choices[Math.floor(draw(s.seed,'chat',pair(a,b),s.day,bond.count)*choices.length)]
}
// Only completed conversations affect closeness. The active exchange belongs
// to the live actors and is deliberately absent from a save.
export function smallTalk(s,w,a,b,prompt){
  if(a===b||!connected(a,b)||![a,b].every(p=>available(p)&&s.people[p.id].home))return false
  if(prompt&&(!invitation(s,w)||a!==b.inviter||prompt!==b.inviteLine))return false
  const bond=bondFor(s,a,b),i=prompt?.i??topic(s,a,b)
  const lines=topics[i]
  const exchange={a,b,bond,i,time:0,phase:-1,lines:[lines[a.nature.talk<40?2:0],lines[b.nature.talk<40?3:1]]}
  for(const p of [a,b]){
    p.exchange=exchange
    w.people[p.id].attend(p===a?b:a,8)
  }
  if(prompt){
    b.inviter=null
    exchange.lines[0]=prompt.text
    tell(s,w,exchange,0)
    exchange.time=3.18
  }
  return true
}

export function overhear(viewer,speaker){
  if(!present(viewer)||!present(speaker)||!samePlace(viewer,speaker))return false
  return distance(viewer,speaker)<96+1.65*viewer.nature.hearing
}

function tell(s,w,talk,phase){
  const {a,b,lines}=talk
  const from=phase?b:a,to=phase?a:b
  if(!phase){
    talk.bond.recent.push(talk.i)
    if(talk.bond.recent.length>=topics.length)talk.bond.recent.shift()
  }
  chat(s,from,to,lines[phase],!!phase)
  for(const p of w.all){
    if(p===from||p===to||!overhear(p,from))continue
    const known=witness(p,from)
    remember(s,p.id,known?from.id:null,'听到'+(known?nameOf(from):'有人')+'说「'+lines[phase]+'」','heard')
  }
  talk.phase=phase
}

export function endTalk(w,p){
  if(!p.exchange)return
  const {a,b}=p.exchange
  for(const member of [a,b]){
    member.exchange=null
    if(member===w.player.person){
      member.focus=null;member.gaze=null;member.attention=0
      if(!member.walking&&!member.active)member.task='idle'
    }else if(member.focus===a||member.focus===b)w.people[member.id].resume()
  }
}
export function stepTalk(s,w,dt){
  let message
  for(const p of w.all){
    const t=p.exchange
    if(!t||p!==t.a)continue
    const {a,b,bond}=t
    if(!connected(a,b)||a.walking||b.walking||a.focus!==b||b.focus!==a){
      endTalk(w,a)
      continue
    }
    t.time+=dt
    if(t.phase===-1&&t.time>=.55)tell(s,w,t,0)
    if(t.phase===0&&t.time>=3.38)tell(s,w,t,1)
    if(t.time<6.65)continue
    if(bond.day!==s.day){bond.day=s.day;bond.count=0}
    const warmth=(a.nature.warmth+b.nature.warmth)/2
    const inc=Math.min(100-bond.value,Math.max(0,Math.round((1+warmth/22)/(1+bond.count*1.45))))
    adjust(s,a,'chat',{affinity:inc,trust:1,mood:2,strain:-2,resentment:-1},b)
    adjust(s,b,'chat',{trust:1,mood:2,strain:-2,resentment:-1},a)
    bond.count++
    if(a===w.player.person||b===w.player.person){
      const partner=a===w.player.person?b:a
      message='和'+partner.name+'聊了一会儿。'
    }
    endTalk(w,a)
  }
  return message
}

// Residents can initiate, but a player is free to pass by without losing
// control of the character. An invitation is local, brief and non-blocking.
export function invitation(s,w){
  const p=w.player.person.inviter
  return p&&available(p)&&available(w.player.person)&&!p.focus&&inEarshot(w.player.person,p)&&connected(w.player.person,p)?p:null
}
export function inviteNeighbor(s,w,dt){
  const hero=w.player.person
  if(nearbyRemarks(s,w,dt))return
  const busy=hero.focus||!available(hero)||!present(hero)||hero.holding
  if(busy){hero.inviter=null;hero.idleTime=0;return}
  hero.idleTime=(hero.idleTime||0)+dt
  if(hero.inviter){
    if(!invitation(s,w)||hero.idleTime>hero.inviteEnds)hero.inviter=null
    return
  }
  if(hero.idleTime<3)return
  const plan=s.life.plan
  const last=plan.lastInvitation
  if(last!=null&&s.minute-last<(s.day===1?2:88))return
  const candidates=w.all.filter(p=>p!==hero&&s.people[p.id].home&&inEarshot(hero,p)&&connected(hero,p)&&available(p)&&!p.focus&&
    !p.reserved&&!p.reaction&&['idle','look','rest','watch','warm','inspect'].includes(p.task))
  const interest=p=>p.nature.talk+affinity(s,p,hero)+disposition(s,p,hero)+(p.nature.ties[hero.id]?p.nature.family:0)
  const speaker=candidates.sort((a,b)=>interest(b)-interest(a))[0]
  if(!speaker||interest(speaker)<67)return
  const recent=plan.invitedTopics??=[]
  const i=topic(s,speaker,hero,recent)
  plan.lastInvitation=s.minute
  if(i==null)return
  recent.push(i)
  hero.inviteLine={speaker,i,text:topics[i][speaker.nature.talk<40?2:0]}
  hero.inviter=speaker
  hero.inviteEnds=hero.idleTime+7
  w.people[speaker.id].face(hero)
}
