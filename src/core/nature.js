import {profiles} from './catalog.js'
import {clamp,condition} from './provisions.js'
import {skills} from './skills.js'

export const attributes={strength:'力量',pace:'步速',hearing:'听觉',sight:'视距',field:'视野宽度',alert:'警觉',warmth:'亲和'}
export const motives={family:'重视家人',caution:'谨慎',willpower:'毅力',talk:'健谈',morality:'道德感'}
export const careers={
  none:{label:'无职业经历',bonus:{}},
  hunter:{label:'猎人',bonus:{strength:24,pace:7,hearing:24,sight:19,field:22,alert:26},skills:{tracking:2,firearms:2}},
  kitchen:{label:'厨师',bonus:{warmth:12,hearing:5},skills:{cooking:2}},
  host:{label:'旅店经营',bonus:{warmth:10,alert:5}},
  outdoors:{label:'野外行旅',bonus:{strength:9,pace:8,sight:6,alert:6}}
}
const aging={strength:-15,pace:-19,hearing:-14,sight:-8,field:-7,alert:-10,warmth:16}
export const phases=age=>age>=60?'长者':age>=40?'中年':age>=18?'青壮年':age>=14?'少年':'儿童'
export const realName=p=>p.identity.job==='keeper'?p.identity.name:p.identity.title
export function buildNature(base,edit={}){
  const entry=base.life||{}
  const age=Math.min(95,Math.max(8,Math.round(edit.age??base.identity.age)))
  const career=Object.hasOwn(careers,edit.career)?edit.career:(entry.career||'none')
  const job=careers[career],experience=Math.min(1.4,Math.max(0,(age-40)/24))
  const result={age,career,stage:phases(age),ties:entry.ties||{},parts:{},skills:{...base.skills}}
  result.tread=clamp(edit.tread??base.animation?.tread??50)
  for(const k in motives)result[k]=clamp(edit[k]??entry[k]??50)
  for(const k in attributes){
    const years=Math.round(aging[k]*experience)
    const training=job.bonus[k]||0
    const temperament=k==='alert'?Math.round((result.caution-50)*.25):0
    const offset=Math.max(-50,Math.min(50,edit[k]||0))
    result.parts[k]={years,training,temperament,offset}
    result[k]=clamp(50+years+training+temperament+offset)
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
export function applyNature(p,stats){
  const base=profiles[p.profileId]
  const n=p.nature=buildNature(base,stats.tuning)
  p.profile={...base,identity:{...base.identity,age:n.age},skills:n.skills,
    personality:{...base.personality,drives:{...base.personality.drives,caution:n.caution/100,protect:n.family/100}}}
  stats.skills=n.skills
  stats.armed=!!(base.equipment?.includes('rifle')&&n.skills.firearms)
  stats.strength=n.strength
  stats.hearing=n.hearing
  stats.courage=n.family/100
  p.condition=condition(stats)
  p.offsets.response=(.25/base.personality.tempo+p.effect.reaction)*(1.5-n.alert/100)
  return n
}
export const strideFactor=p=>p.nature ? .55+p.nature.pace*.009 : 1
export const runCost=p=>Math.max(4,Math.round(14-(p.nature?.strength??50)*.1))
export const nameOf=p=>realName(p.profile)
