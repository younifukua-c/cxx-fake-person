import {canPerform} from './skills.js'
import deck from '../stories/events.json' with {type:'json'}
import {draw} from './random.js'
export {deck}
const fits=(rule,facts)=>(rule.requires||[]).every(k=>facts.has(k))&&!(rule.unless||[]).some(k=>facts.has(k))
function weighted(items,roll,weight){
  const entries=items.map(item=>[item,weight(item)])
  let threshold=roll*entries.reduce((s,[,w])=>s+w,0)
  for(const [item,w] of entries){
    threshold-=w
    if(threshold<0)return item
  }
}

export function reaction(p,event,roll,facts,occupied){
  const {likes,drives}=p.profile.personality
  const carrying=p.task==='carry'
  const attending=p.focus||p.active||p.rising||p.reaction||p.reserved
  const available=(event.reactions||[]).filter(r=>
    (r.action==='continue'||canPerform(p.profile,r.action))&&
    fits(r,facts)&&(!r.at||(!occupied.has(String(r.at))&&!carrying&&
      p.profile.identity.job!=='guest'))&&
    (!attending||r.action==='continue'))
  return weighted(available,roll,r=>{
    const liking=likes.includes(r.action==='continue'?p.task:r.action)?1.65:1
    const attention=r.action==='continue'&&carrying?6:1
    return r.weight*liking*attention*(.08+(drives?.[r.drive]??.45))**2
  })
}

// One state per night. Dialogue, work and completed reactions write the same
// facts. Only rules that are true at dispatch time may enter the draw.
export function eventLoop(seed,people,config=deck){
  const facts=new Set(),pending=[],log=[],occurrences=new Map()
  let now=0,turn=0,previous=''
  const between=([a,b])=>a+(b-a)*draw(seed,'interval',turn)
  let next=between(config.first)
  function apply(effects,who){
    if(!effects)return
    for(const key of effects.add||[])facts.add(key)
    for(const key of effects.remove||[])facts.delete(key)
    for(const link of effects.then||[]){
      const probability=link.chance??1
      const stream=who+'/'+link.event
      const n=occurrences.get(stream)||0
      occurrences.set(stream,n+1)
      if(draw(seed,'trigger',stream,n)>=probability)continue
      pending.push({id:link.event,at:now+link.delay})
    }
    log.push({time:now,who,effects})
  }
  function fire(id){
    const event=config.events[id]
    if(!event||!fits(event,facts)){
      log.push({time:now,blocked:id,facts:[...facts]})
      return
    }
    const choices={},occupied=new Set()
    const residents=Object.values(people).filter(h=>!h.person.absent&&!h.person.private&&(!h.person.zone||h.person.zone==='hall'))
    // An available position is reserved by the first person to react.
    const latency=h=>h.person.offsets.response+.35*draw(seed,turn,id,h.person.id)
    residents.sort((a,b)=>latency(a)-latency(b))
    for(const h of residents){
      const p=h.person
      p.memory.notice(id)
      if(h===people.zhou)continue
      const pick=reaction(p,event,draw(seed,turn,id,p.id,'reaction'),facts,occupied)
      if(!pick)continue
      if(pick.at)occupied.add(String(pick.at))
      choices[p.id]=pick.action
      const result=reason=>log.push({time:now,source:id,who:p.id,action:pick.action,reason})
      h.react(event.source,pick,latency(h),()=>{
        result('completed')
        apply(pick.effects,p.id)
      },result)
    }
    previous=id
    const entry={time:now,id,choices,message:event.message,sound:event.sound}
    log.push(entry)
    apply(event.effects,id)
    turn++
    next=now+between(config.interval)
    return entry
  }
  function tick(dt,canPlay){
    now+=dt
    if(!canPlay)return
    const due=pending.findIndex(item=>item.at<=now)
    if(due>=0)return fire(pending.splice(due,1)[0].id)
    if(now<next)return
    const pool=Object.keys(config.events).filter(k=>config.events[k].weight>0&&fits(config.events[k],facts))
    const choices=pool.length>1?pool.filter(k=>k!==previous):pool
    const id=weighted(choices,draw(seed,'event',turn),k=>config.events[k].weight)
    if(id)return fire(id)
    next=now+1
  }
  const snapshot=()=>({now,turn,next,previous,log:log.slice(-80),pending:[...pending],facts:[...facts],occurrences:[...occurrences]})
  function restore(data){
    now=data.now;turn=data.turn;next=data.next;previous=data.previous
    pending.splice(0,pending.length,...data.pending)
    log.splice(0,log.length,...data.log)
    facts.clear();occurrences.clear()
    for(const id of data.facts)facts.add(id)
    for(const [id,n] of data.occurrences)occurrences.set(id,n)
  }
  return {snapshot,restore,tick,fire,apply,facts,log}
}
