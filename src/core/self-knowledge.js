import {draw} from './random.js'
import {clamp} from './provisions.js'
import {bathroomEntry} from './estate-layout.js'
import {familyBasin,bathroom} from './wash-layout.js'

export const dimensions=['iq','looks','endurance','strength','hearing','warmth']
const truth=(s,p,key)=>key==='endurance'?s.people[p.id].endurance:p.nature[key]
const record=(s,p,key)=>s.people[p.id].selfKnowledge?.[key]
const ready=(s,p)=>p?.nature?.skills&&s?.people?.[p.id]?.skills===p.nature.skills&&s.people[p.id].alive&&!p.absent
const known=(key,p,entry)=>key==='iq'&&p.nature.iq>120||
  !!entry?.experienced&&Object.values(entry.voices??{}).filter(v=>v.honest).length>=4
const normal=(key,value)=>clamp(key==='iq'?value-50:value)
const scale=value=>Math.max(1,Math.ceil(value/20))
const band=score=>['unknown','low','modest','fair','good','high'][score]

// Uncertain axes leave this module as coarse impressions. Changing a true
// score in the editor must not move a guessed point without new evidence.
export function readSelf(s,p,reveal=false){
  return dimensions.map(key=>{
    const entry=record(s,p,key)
    if(reveal||known(key,p,entry)){
      const value=truth(s,p,key)
      return {key,value,radius:normal(key,value)/100,band:'known',experienced:!!entry?.experienced}
    }
    const level=entry?scale(entry.estimate):0
    return {key,radius:level/5,band:band(level),experienced:!!entry?.experienced}
  })
}

function observe(s,p,key,estimate,witness){
  const book=s.people[p.id].selfKnowledge??={}
  const entry=book[key]??={estimate:50}
  // First impressions are uncertain. Each witness has one vote regardless
  // of repeat visits. No repeated credit for a single day or one mirror.
  if(witness){
    const voices=entry.voices??={}
    if(voices[witness.id]?.day===s.day)return false
    voices[witness.id]={day:s.day,honest:witness.honest||!!voices[witness.id]?.honest}
    if(key==='looks'&&estimate>=80)entry.praised=true
  }else{
    if(entry.experienced===s.day)return false
    entry.experienced=s.day
  }
  // A strong first-hand impression reinforces praise once. It never
  // counts as an extra witness or modifies the underlying appearance.
  const corroborated=key==='looks'&&entry.praised&&entry.experienced&&!entry.reinforced&&truth(s,p,key)>=85
  if(corroborated)entry.reinforced=true
  const weight=corroborated?.81:.47
  entry.estimate=Math.round(entry.estimate*(1-weight)+clamp(estimate)*weight)
  return true
}
function experience(s,p,key){
  const noise=draw(s.seed,'experience',p.id,key,s.day)*18-9
  return observe(s,p,key,normal(key,truth(s,p,key))+noise)
}

// A room glance, a click or a fabricated command alone cannot count as
// exercise. Running pays a real energy cost, hay is carried while walking.
export function noteExperience(s,p){
  if(!ready(s,p)||p.private)return
  if(p.runStart!=null&&p.runStart-s.people[p.id].energy>=2&&record(s,p,'endurance')?.experienced!==s.day)
    experience(s,p,'endurance')
  if(p.walking&&p.feedCarry==='hay'&&record(s,p,'strength')?.experienced!==s.day)
    experience(s,p,'strength')
  if(p.exchange?.phase===1&&record(s,p,'warmth')?.experienced!==s.day)experience(s,p,'warmth')
}

// Both mirrors teach the same daily fact, but each has its own approach
// and privacy queue. Recheck the chosen room at the end of the action.
export function mirrorStation(plan,room){
  if(plan[room]||plan[room+'Queue']?.length)return
  if(room==='primary')return familyBasin
  if(room==='indoor')return {origin:bathroom.basin.origin,at:bathroomEntry.mirror}
}
export function mirrorImpression(s,p,room='indoor'){
  const station=mirrorStation(s.life.plan,room)
  if(!station)return false
  const [x,y]=station.at
  if(!ready(s,p)||p.walking||p.private||p.zone!=='hall'||
     Math.hypot(p.x-x,p.y-y)>32)return false
  experience(s,p,'looks')
  return readSelf(s,p).find(row=>row.key==='looks')
}

export function hearAssessment(s,p,key,speaker){
  if(!ready(s,p)||!dimensions.includes(key)||!speaker?.id||speaker.id===p.id)return
  const value=normal(key,truth(s,p,key))
  const {id,honesty,affection,politeness}=speaker
  const kind=honesty<42?'flatter':affection>=80&&honesty<85?'protect':
    value<50&&politeness>=70&&honesty<75?'gentle':honesty>=60?'honest':'uncertain'
  const honest=kind==='honest'
  const noise=draw(s.seed,'opinion',p.id,id,key,s.day)*2-1
  const estimate=clamp(value+({flatter:34,protect:25,gentle:19,honest:0,uncertain:noise*18})[kind]+noise*5)
  observe(s,p,key,estimate,{id,honest})
  return band(scale(estimate))
}

const thoughts={
  strength:'提过那桶水，我才知道自己的手劲。',
  endurance:'跑完那段路，我记住了自己什么时候开始喘。',
  warmth:'聊过之后，才知道我能不能让人放松下来。',
  hearing:'回想刚才听见的动静，我对自己的耳力有了点数。',
  iq:'把说过的话和约定对上，我才知道自己能理清多少线索。'
}
export function reflectOnSelf(s,p){
  if(!ready(s,p)||p.private||p.bed)return ''
  const life=s.life
  const memories=life.memories[p.id]??[]
  const changes=life.changes??[]
  const experienced=key=>record(s,p,key)?.experienced===s.day
  const today=m=>m.day===s.day&&m.minute<=s.minute
  const done=reason=>changes.some(m=>today(m)&&m.who===p.id&&m.reason===reason)
  const tryIt=(key,evidence)=>!experienced(key)&&evidence&&experience(s,p,key)&&thoughts[key]
  return tryIt('iq',memories.some(m=>today(m)&&m.kind==='check'))||
    tryIt('hearing',memories.some(m=>today(m)&&m.kind==='heard'))||
    tryIt('strength',life.plan.chores?.draw?.by===p.id)||
    tryIt('endurance',done('rush'))||
    tryIt('warmth',done('chat'))||
    (p.nature.iq>120?'我知道自己脑子转得快，也得听听别人怎么说。':'光坐着想也想不明白，得亲自试试。')
}
