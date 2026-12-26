import {witness,present,distance,conversationRange,voiceMode} from './recollections.js'
import {samePlace,atGate} from './grounds.js'
import {resolveTension,tensions} from './temperament.js'
import {socialEffect,recentActivities,disposition} from './relationships.js'

const groups={
  check:['stand','sick','work','date','knock','caught','hand','duty','visitor','door','signal'],
  origin:['road','work','family','friend','bridge','water','contact','rain','visitor','knock','dinner'],
  clue:['sick','hand','injury','signal','steps','bridge','water','date','door','caught','hayNoise','washNoise','dinnerRecall'],
  things:['screen','bag','shoe','herb','black','money','secondPhone','mirrorTalk','cupTalk','strapAgain'],
  lodge:['room','rain','barn','dinner','dinnerWait','fireWarm','woodTalk','tapWater','washWhy','hayLight']
}
export const orders=['recent','check','origin','clue','things','lodge','daily','act','scare']
// Keep group membership and the response together. The action picker and
// conversation journal read the same options, including learned reactions.
const gestures={
  wave:['greet','wave'],nod:['greet','nod'],thanks:['greet','nod'],bow:['greet','bow'],
  listen:['signal','listen'],stop:['signal','nod'],refuse:['signal','nod'],point:['signal','look'],
  reassure:['care','thanks'],checkIn:['care','nod'],cheer:['care','wave']
}
export const actionGroups=['greet','signal','care','agreement','scare']
export const reports=['radio','tv']

// Knowledge belongs to this listener, never to the cast profile or seed.
export function received(s,actor){
  return (s?.life?.broadcasts??actor.broadcasts)?.[actor.id]||[]
}
export function tuneIn(s,actor,device){
  if(!reports.includes(device))return false
  const owner=s?.life??actor
  const book=owner.broadcasts??={}
  const list=book[actor.id]??=[]
  if(list.includes(device))return false
  list.push(device)
  return true
}
export function pranks(s,p){
  const child=(p.nature?.age??p.profile.identity.age)<14
  const learned=received(s,p)
  if(!child&&!learned.length)return []
  const list=['boo','clap','feint']
  if(child||learned.includes('tv'))list.push('shadow')
  if(learned.includes('radio'))list.push('knock')
  return list
}
export function canMeet(hero,other){
  if(!present(hero)||!present(other)||hero===other||hero.serving||other.serving)return false
  if(other.zone==='outside')return atGate(hero)
  return samePlace(hero,other)&&distance(hero,other)<=conversationRange
}

// Only short, public subjects. Personal matters, testimony, demonstrations
// and physical contact keep their existing face-to-face checks.
const briefTopics=new Set(['weather','food','warmth','shutDoor'])
const publicTasks=new Set(['cut','stir','serve','carry','eat','dishes','tend','warm'])
export function briefRemark(row){
  return row.id==='life-news'||row.id==='social-'+row.key&&
    (briefTopics.has(row.key)||row.key==='seen'&&publicTasks.has(row.task))
}

const recentActs=['clean','watch','warm','cut','stir','serve','carry','eat','dishes','tend','rest','look']
// Resolve at speaking distance. A trip scheduled for later or a neighbour's
// report cannot stand in for something the resident did today.
export function dailyAnswer(s,hero,p){
  const mode=voiceMode(s,hero,p)
  if(!mode)return
  const task=p.task==='listen'?p.seatTask:p.task
  const activity=p.walking?'walk':recentActs.includes(task)?task:null
  // Don't shout a personal memory across the room.
  if(mode==='call')return {activity}
  const last=s.life.memories[p.id]?.find(m=>m.kind==='self'&&m.about===p.id&&
    m.day===s.day&&m.minute<=s.minute&&!m.text.startsWith('我说「'))
  return {activity,recall:last?.text}
}
export function seenTask(hero,p){
  if(!witness(hero,p)||p.exchange||p.focus)return
  if(p.walking)return 'walk'
  if(recentActs.includes(p.task))return p.task
}
export function choicesFor(s,hero,p,{visit,follow,room=false,actions=false}={}){
  const rows=[]
  const known=received(s,hero)
  const home=room&&s?.people[p.id]?.home
  const state=p.memory.state
  const add=(id,tags,extra)=>rows.push({id,tags,...extra})
  const local=(key,tags)=>add('social-'+key,tags,{key})
  if(!visit&&!follow){
    if(home){
      add('life-idle',['recent','daily'],{key:'idle'})
      for(const action of recentActivities(s,hero,p))local('shared.'+action,['recent','daily'])
      add('life-chat',['recent'],{key:'chat'})
      add('life-news',['recent','daily'],{key:'news'})
      if(p!==hero&&s.people[p.id].alive)add('life-duty',['recent','lodge','daily'],{key:'arrangeDuty'})
      local('shutDoor',['daily','lodge'])
      add('life-people',['daily'],{key:'people'})
      add('life-assess',['daily'],{key:'assess'})
      if(hero.nature.skills.verify||p.nature.skills.verify)add('life-pledge',['check','act','daily'],{key:'pledge'})
      const pair=[hero.id,p.id].sort().join('/')
      if(s.life.agreements[pair])add('life-test',['check','act'],{key:'test'})
      if(s.cases.some(c=>c.accounts[p.id]))add('question',['recent','clue'],{key:'case'})
    }
    const task=seenTask(hero,p)??s?.life?.memories[hero.id]?.find(m=>m.day===s.day&&m.about===p.id&&
      m.kind==='seen'&&recentActs.includes(m.task)&&s.minute-m.minute<60)?.task
    if(task)add('social-seen',['recent','daily'],{key:'seen',task})
    local('weather',['recent','lodge'])
    for(const row of tensions(s,hero,p))add('social-'+row.key,['recent','daily'],row)
    for(const source of known)local(source,['recent','clue'])
  }
  const available=follow??visit??p.memory.topics()
  for(const t of available){
    const used=state.asked.has(t)
    const clue=!!(p.profile.dialogue[t]?.seen||p.profile.dialogue[t]?.heard)
    const tags=Object.keys(groups).filter(k=>groups[k].includes(t))
    if(clue&&!tags.includes('clue'))tags.push('clue')
    if(!tags.length)tags.push('daily')
    if(follow||visit||p.profile.opening.includes(t)||clue||p.memory.history.slice(-3).some(a=>a.leads.includes(t)))tags.push('recent')
    add('ask-'+t,tags,{topic:t,used,lead:clue&&!used})
  }
  if(!visit&&!follow){
    for(const key of ['warmth','roadNews','sleep','food','nextDay'])local(key,['daily','lodge'])
    for(const key of Object.keys(gestures))local(key,['act'])
    for(const key of pranks(s,hero))local(key,['scare','act'])
  }
  if(actions)return rows.filter(row=>row.tags.includes('act')).map(row=>{
    const group=row.tags.includes('scare')?'scare':gestures[row.key]?.[0]??'agreement'
    return {...row,tags:[group]}
  })
  return rows
}

// A flinch is a human reaction, never a verdict.
export function socialBeat(s,a,b,choice){
  if(!canMeet(a,b)&&!(briefRemark(choice)&&voiceMode(s,a,b)))return
  const {key,task}=choice
  if(choice.step)return resolveTension(s,a,b,choice)
  if(key.startsWith('shared.')){
    if(!s?.life||!recentActivities(s,a,b).includes(key.slice(7)))return
    return disposition(s,b,a)<-26?'shared.cold':key
  }
  if(key==='seen')return 'seen.'+task
  if(key==='weather')return 'weather.'+(s?.weather?.id||'rain')
  if(reports.includes(key)&&!received(s,a).includes(key))return
  const prank=pranks(s,a).includes(key)
  const gesture=Object.hasOwn(gestures,key)
  if(!prank&&!gesture&&!briefTopics.has(key)&&!['radio','tv','roadNews','sleep','nextDay'].includes(key))return
  if(prank||gesture){
    const recent=prank&&b.lastScare!=null&&b.elapsed-b.lastScare<25
    const alert=(b.nature?.alert??50)>=65
    a.beat={kind:key,start:a.elapsed}
    b.beat={kind:prank?'startled':gestures[key][1],start:b.elapsed+.39,
      force:recent?.28:alert?.72:1}
    if(prank){
      socialEffect(s,a,b,recent?'again':'scare')
      b.lastScare=b.elapsed
      if(recent)return 'again'
      if(alert)return 'alert'
    }
  }
  return key
}
