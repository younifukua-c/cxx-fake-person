import {draw} from './random.js'
import {socialEffect,opinion} from './relationships.js'

// Story-owned flaws take precedence. Each generated candidate has its own
// stable roll, so changing presentation or adding dialogue cannot reroll it.
const weights={
  protect:n=>n.family>=65&&n.caution>=55?(n.family+n.caution+100-n.talk)*(n.age>=55?1.4:1):0,
  fuss:n=>n.family>=60&&n.talk>=45?(n.family+n.talk)*(n.skills.cooking?1.65:1):0,
  check:n=>n.caution+(n.career==='host'?65:0),
  proud:n=>(100-n.talk)+(n.career==='outdoors'?65:0)
}
export const flawIds=Object.keys(weights)
export function flawOf(seed,id,profile,nature,stored){
  if(profile.life?.fixedFlaw)return profile.life.fixedFlaw
  if(flawIds.includes(stored))return stored
  let best=-1,winner
  for(const [key,weight] of Object.entries(weights)){
    const chance=weight(nature)
    if(!chance)continue
    const score=Math.log(Math.max(.000001,draw(seed,'disposition',id,key)))/chance
    if(!winner||score>best){best=score;winner=key}
  }
  return winner||'check'
}
export const habit=(s,p)=>s?.people[p.id]?.flaw??p.profile.life?.fixedFlaw
export const matters=(s,a,b)=>s?.life?.matters?.[a.id+'/'+b.id]??{}
export function tensions(s,a,b){
  if(!s?.life)return []
  const story=matters(s,a,b)
  const who=habit(s,b)
  const rows=[]
  if(who&&(!story.resolved||story.day!==s.day)){
    const topic=story.raised&&!story.resolved?['share','press']:['raise']
    for(const step of topic)rows.push({key:step+'.'+who,step,who})
  }
  if(habit(s,a)==='check'&&story.recheck!==s.day&&
    (b.memory.history.length||s.life.memories[a.id]?.some(m=>m.about===b.id&&m.kind==='received'))){
    rows.push({key:'recheck',step:'recheck'})
  }
  if(opinion(s,b,a).resentment>0&&story.apology!==s.day)rows.push({key:'apology',step:'apology'})
  return rows
}
export function resolveTension(s,a,b,row){
  if(!tensions(s,a,b).some(item=>item.key===row.key&&item.step===row.step))return
  const log=s.life.matters??={}
  const state=log[a.id+'/'+b.id]??={}
  const step=row.step
  if(step==='recheck')state.recheck=s.day
  if(step==='apology')state.apology=s.day
  if(step==='raise'){
    state.raised=true;state.day=s.day;state.resolved=false
    b.beat={kind:'refuse',start:b.elapsed+.12}
  }
  if(step==='share'||step==='press'){
    state.resolved=step;state.day=s.day
    b.beat={kind:step==='share'?'nod':'refuse',start:b.elapsed+.15}
  }
  if(step!=='raise'){
    socialEffect(s,a,b,step)
    if(!s.people[b.id].home&&['press','recheck'].includes(step))b.memory.state.patience+=1
  }
  return row.key
}
