import {profiles} from './catalog.js'
import {clamp,condition} from './provisions.js'
import {skills} from './skills.js'
import {capEnergy,jogCost,sprintCost,physicalCondition,trainEndurance} from './stamina.js'

export const attributes={strength:'力量',pace:'步速',hearing:'听觉',sight:'视距',field:'视野宽度',alert:'警觉',warmth:'亲和'}
export const motives={family:'重视家人',caution:'谨慎',willpower:'毅力',talk:'健谈',morality:'道德感',honesty:'诚实',politeness:'礼貌'}
export const proportions={height:{label:'身高比例',min:92,max:108},frameWidth:{label:'体宽比例',min:91,max:109}}
export const careers={
  none:{label:'无职业经历',bonus:{}},
  hunter:{label:'猎人',endurance:79,bonus:{strength:36,pace:7,hearing:24,sight:19,field:22,alert:26},skills:{tracking:2,firearms:2}},
  kitchen:{label:'厨师',bonus:{warmth:12,hearing:5},skills:{cooking:2}},
  host:{label:'旅店经营',bonus:{warmth:10,alert:5}},
  outdoors:{label:'野外行旅',endurance:16,bonus:{strength:9,pace:8,sight:6,alert:6}}
}
const aging={hearing:-14,sight:-8,field:-7,alert:-10,warmth:16}
export const phases=age=>age>=60?'长者':age>=40?'中年':age>=18?'青壮年':age>=14?'少年':'儿童'
export const realName=p=>p.identity.job==='keeper'?p.identity.name:p.identity.title
export function buildNature(base,edit={},random=()=>.5,exactAge){
  const entry=base.life||{}
  exactAge=Math.min(95,Math.max(8,exactAge??edit.age??base.identity.age))
  const age=Math.floor(exactAge)
  const career=Object.hasOwn(careers,edit.career)?edit.career:(entry.career||'none')
  const job=careers[career],experience=Math.min(1.4,Math.max(0,(exactAge-40)/24))
  const body=physicalCondition(exactAge,job)
  const result={age,exactAge,career,stage:phases(age),ties:entry.ties||{},parts:{},skills:{...base.skills}}
  result.physical={enduranceTraining:body.enduranceTraining}
  result.tread=clamp(edit.tread??base.animation?.tread??50)
  result.laziness=clamp(edit.laziness??entry.laziness??(base.personality?.drives?.laziness??0)*100)
  for(const [key,{min,max}] of Object.entries(proportions)){
    if(Number.isFinite(edit[key]))result[key]=Math.max(min,Math.min(max,Math.round(edit[key])))
  }
  const score=(key,low,span)=>Math.round(low+span*random('profile-value',key))
  result.iq=Math.max(50,Math.min(150,Math.round(edit.iq??entry.iq??score('iq',78,48))))
  result.looks=clamp(edit.looks??entry.looks??score('looks',24,72))
  const social={honesty:score('honesty',32,64),politeness:score('politeness',18,78)}
  for(const k in motives)result[k]=clamp(edit[k]??entry[k]??social[k]??50)
  for(const k in attributes){
    const ability=body[k]
    const training=ability?Math.round(ability.training):job.bonus[k]||0
    const years=ability?Math.round(ability.delta)-training:Math.round(aging[k]*experience)
    const temperament=k==='alert'?Math.round((result.caution-50)*.25):0
    // Save an adjustment relative to age and training. The final ability
    // must still be able to reach either end of the 0–100 scale.
    const basePoints=50+years+training+temperament
    const offset=clamp(basePoints+(edit[k]||0))-basePoints
    result.parts[k]={years,training,temperament,offset}
    result[k]=basePoints+offset
    // The panel shows whole points, but movement and recovery change daily.
    if(ability)result.physical[k]=result[k]===0||result[k]===100?result[k]:50+ability.delta+offset
  }
  for(const [k,n] of Object.entries(job.skills||{}))result.skills[k]=Math.max(result.skills[k]||0,n)
  for(const k of Object.keys(skills)){
    if(!(k in (edit.skills||{})))continue
    const n=Math.round(Math.max(0,Math.min(5,edit.skills[k])))
    if(n)result.skills[k]=n
    else delete result.skills[k]
  }
  return result
}
export function applyNature(p,stats,exactAge){
  const base=profiles[p.profileId]
  const previous=p.nature
  const n=p.nature=buildNature(base,stats.tuning,p.random,exactAge)
  if(n.height!=null||previous?.height!=null)p.height=base.appearance.height*(n.height??100)/100
  if(n.frameWidth!=null)p.frameWidth=n.frameWidth/100
  else if(previous?.frameWidth!=null)delete p.frameWidth
  p.profile={...base,identity:{...base.identity,age:n.age},skills:n.skills,
    personality:{...base.personality,drives:{...base.personality.drives,caution:n.caution/100,protect:n.family/100}}}
  stats.skills=n.skills
  stats.armed=!!(base.equipment?.includes('rifle')&&n.skills.firearms)
  stats.strength=n.physical.strength
  trainEndurance(stats,n.physical.enduranceTraining)
  if(stats.endurance!=null)capEnergy(stats)
  stats.hearing=n.hearing
  stats.courage=n.family/100
  if(stats.clothing)p.clothing=stats.clothing
  p.condition=condition(stats)
  p.offsets.response=(.25/base.personality.tempo+p.effect.reaction)*(1.5-n.alert/100)
  return n
}
export const strideFactor=p=>p.nature ? .55+(p.nature.physical?.pace??p.nature.pace)*.009 : 1
export const runCost=p=>p?.sprinting?sprintCost:jogCost
export const nameOf=p=>realName(p.profile)
