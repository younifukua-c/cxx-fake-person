import {perception,volume} from './senses.js'
import {samePlace,atGate,onEstate} from './grounds.js'
import {nameOf} from './nature.js'
import {affinity,socialEffect} from './relationships.js'

const limit=64
export const present=p=>p&&!p.absent&&!p.private
export const distance=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)*1.65)
export const conversationRange=250
export function witness(p,other){
  if(!present(p)||!present(other)||!samePlace(p,other))return false
  // Awareness at arm's length doesn't identify a speaker behind our back.
  const heading=p.gaze??p.heading
  return Math.cos(heading)*(other.x-p.x)+Math.sin(heading)*(other.y-p.y)*1.65>0&&
    perception(p,other,true)>.48
}
export function remember(s,id,about,text,kind='seen',task){
  const book=s.life.memories[id]??=[]
  book.unshift({day:s.day,minute:Math.floor(s.minute),about,text,kind,...(task?{task}:{})})
  if(book.length>limit)book.length=limit
  return book[0]
}
export function sceneFact(s,world,p,description){
  remember(s,p.id,p.id,'我'+description,'self')
  for(const other of world.all){
    if(other!==p&&witness(other,p))remember(s,other.id,p.id,nameOf(p)+description,'seen',p.task)
  }
}
export function chat(s,a,b,text,reply=false,question){
  if(!present(a)||!present(b))return false
  const acrossGate=a.zone==='outside'&&atGate(b)||b.zone==='outside'&&atGate(a)
  if(!acrossGate&&(!samePlace(a,b)||distance(a,b)>conversationRange))return false
  recordLine(s,a,b,text,reply,question)
  return true
}
function recordLine(s,a,b,line,reply,question){
  const text=line?.text??line
  const heard=remember(s,b.id,a.id,nameOf(a)+(reply?'回答我':'主动找我说过')+'「'+text+'」','received')
  const said=remember(s,a.id,b.id,(reply?'我回答了':'我找过')+nameOf(b)+'，说的是「'+text+'」',reply?'answered':'initiated')
  if(line?.key)heard.lineKey=said.lineKey=line.key
  if(reply&&question){
    heard.dialogue={question:question.text??question,answer:text}
    if(question.key)heard.dialogue.questionKey=question.key
  }
}
export const hearingThreshold=.025
export function audible(p,event,rangeScale=1,transmission){
  if(!present(p))return 0
  const wall=transmission==null&&p.zone!==event.zone?.34:0
  const [a,b]=onEstate(p.zone,p.x,p.y),[x,y]=onEstate(event.zone,event.x,event.y)
  const d=Math.hypot(a-x,(b-y)*1.65)/1250+wall
  return volume(d/rangeScale,event.type,p.nature?.hearing)*(transmission??1)
}
// Recognising words over kitchen noise takes more than hearing a sound.
// Check the quieter speaker and the poorer ear too, before recording either line.
function clearCall(from,to){
  const noise=['cut','dishes','run'].includes(to.task)||to.running
  const projection=.88+(from.nature?.talk??50)*.003
  return audible(to,{type:'call',x:from.x,y:from.y,zone:from.zone},projection)>=(noise?.59:.49)
}
export function voiceMode(s,a,b,needsReply=true){
  if(!s?.life||!present(a)||!present(b)||a===b||!samePlace(a,b)||a.zone==='outside'||
     a.serving||b.serving||!s.people[a.id]?.home||!s.people[b.id]?.home)return
  const gap=distance(a,b)
  if(gap<=conversationRange)return 'near'
  // Familiar people are more comfortable calling across the room. Keep
  // voices down during sleeping hours, or when someone else has the floor.
  if(s.minute<7*60||s.minute>=22*60||b.exchange||b.focus&&b.focus!==a)return
  if(gap>340+5*affinity(s,a,b))return
  if(clearCall(a,b)&&(!needsReply||clearCall(b,a)))return 'call'
}
export function quickExchange(s,a,b,question,answer){
  const mode=voiceMode(s,a,b,answer!==undefined)
  if(!mode)return
  recordLine(s,a,b,question,false)
  if(answer!==undefined)recordLine(s,b,a,answer,true,question)
  return mode
}
export function sound(s,world,type,point,text,source){
  const event={type,text,x:point.x,y:point.y,zone:point.zone,source,at:s.minute,heard:[]}
  for(const p of world.all){
    if(audible(p,event)<hearingThreshold)continue
    event.heard.push(p.id)
    if(p.id===source)continue
    const known=source&&witness(p,world.people[source]?.person)
    remember(s,p.id,known?source:null,'听到'+text,'heard')
  }
  s.life.cues.push(event)
  if(s.life.cues.length>10)s.life.cues.shift()
  return event
}

export const signs={nod:'点两下头',turn:'先向左看，再回头',bow:'欠身行礼'}
export function agree(s,initiator,other,performer,sign){
  if(!Object.hasOwn(signs,sign)||!present(initiator)||!present(other)||initiator===other||
     !samePlace(initiator,other)||distance(initiator,other)>250||![initiator,other].includes(performer))return false
  const trained=[initiator,other].filter(p=>p.nature.skills.verify)
  if(!trained.length)return false
  const witness=performer===other?initiator:other
  const id=[initiator.id,other.id].sort().join('/')
  const record={sign,performer:performer.id,witness:witness.id,day:s.day,status:'pending'}
  s.life.agreements[id]=record
  chat(s,initiator,other,'再见面时，'+nameOf(performer)+'会'+signs[sign]+'。')
  return true
}
export const agreement=(s,a,b)=>s.life.agreements[[a.id,b.id].sort().join('/')]
export function demonstrate(s,world,actor,other,sign){
  const record=agreement(s,actor,other)
  if(!record||record.performer!==actor.id||record.status==='passed'||!Object.hasOwn(signs,sign)||
    !present(actor)||!present(other)||distance(actor,other)>250||!samePlace(actor,other)||
    actor.walking||other.walking||actor.signal||actor.gesture)return false
  actor.signal={sign,other:other.id,elapsed:0,seen:0}
  return true
}
export function updateSigns(s,world,dt){
  for(const actor of world.all){
    const signal=actor.signal
    if(!signal)continue
    const other=world.people[signal.other].person
    signal.elapsed+=dt
    if(distance(actor,other)<=250&&witness(other,actor))signal.seen+=dt
    if(signal.elapsed<1.65)continue
    actor.signal=null
    const record=agreement(s,actor,other)
    if(!record||record.performer!==actor.id)continue
    record.status=signal.seen<1.05?'missed':signal.sign===record.sign?'passed':'different'
    const feedback={passed:'动作合上了。这一项核对通过。',missed:'没看清，再来一次。',different:'和说好的动作不一样。'}[record.status]
    if(record.status!=='missed'){
      socialEffect(s,actor,other,record.status)
      remember(s,other.id,actor.id,nameOf(actor)+'做了约定动作。'+feedback,'check')
      remember(s,actor.id,other.id,'我向'+nameOf(other)+'做了约定动作。'+feedback,'check')
    }
    return feedback
  }
}
