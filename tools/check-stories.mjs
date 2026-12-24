import {canPerform,validSkills} from '../src/core/skills.js'
import {station,furniture,seats} from '../src/core/furniture.js'
import {routeFor} from '../src/core/rounds.js'
import {invalidTrait,supports} from '../src/core/trait-contracts.js'
import {existsSync,readdirSync,readFileSync} from 'node:fs'
import {night,profiles} from '../src/core/catalog.js'
import {tasks,actions} from '../src/core/actions.js'
import {level,porch,stops} from '../src/core/room.js'
import {shots} from '../src/render/lens.js'
import {icon} from '../src/icons.js'
import {deck} from '../src/core/events.js'
import {careers,motives} from '../src/core/nature.js'
import chats from '../src/stories/small-talk.json' with {type:'json'}
import {flawIds} from '../src/core/temperament.js'

let count=0
const faults=[]
const check=(pass,where,message)=>{if(!pass)faults.push(where+' · '+message)}
// The startup language must be readable even when a translation falls back.
const stories=new URL('../src/stories/',import.meta.url)
const locales=readdirSync(stories).filter(file=>/^locale-.*\.json$/.test(file))
check(locales.includes('locale-zh-CN.json'),'locale-zh-CN.json','缺少默认语言包')
for(const file of locales){
  try{
    const pack=JSON.parse(readFileSync(new URL(file,stories),'utf8'))
    check(pack&&typeof pack==='object'&&!Array.isArray(pack),file,'语言包格式错误')
    for(const [id,value] of Object.entries(pack?.messages??{})){
      check(typeof value==='string',file,'消息必须是文本 '+id)
    }
  }catch(error){check(false,file,error.message)}
}
const positive=n=>Number.isFinite(n)&&n>0
const chance=n=>Number.isFinite(n)&&n>=0&&n<=1
const validPoint=(at,area=level)=>Array.isArray(at)&&at.length===2&&at.every(Number.isFinite)&&area.walkable(at)
function reachable(point){
  if(!validPoint(point))return false
  const last=level.route(stops.visitor,point).at(-1)
  return last[0]===point[0]&&last[1]===point[1]
}
for(const [id,point] of Object.entries(stops))check(reachable(point),id,'通道被家具挡住')
const slots=['zhou','dad','mom','gu']
check(chats.length>1,'small-talk','至少需要两个可以轮换的话题')
for(const [i,lines] of chats.entries()){
  check(Array.isArray(lines)&&lines.length===4&&lines.every(t=>typeof t==='string'&&t.trim()),'small-talk.'+i,'需要完整和简短的两组问答')
}
const poses=new Set(['clean','watch','warm','cut','stir','serve','carry','idle','wait','inspect','write','radio','phone','listen','look','search','rest','rummage','offer','receive','drink','dishes'])
for(const [id,action] of Object.entries(actions)){
  check(validSkills(action.requires??{}),id,'技能要求不存在或等级无效')
  check(action.label&&poses.has(action.pose),id,'动作名称或姿态错误')
  for(const k of ['pace','duration','stride'])check(positive(action[k]??1),id,'无效动作参数 '+k)
}
for(const [id,item] of Object.entries(furniture)){
  check(validSkills(item.requires)&&item.requires.furnishing,id,'家具布置要求无效')
}
for(const [id,{at,approach,face}] of Object.entries(seats)){
  check(reachable(at)&&reachable(approach)&&Number.isFinite(face)&&level.clear(at,approach),id,'座位或起身通道被挡住')
}
function checkEffects(effect,where){
  for(const link of effect?.then||[]){
    check(deck.events[link.event],where,'不存在后续事件 '+link.event)
    check(positive(link.delay)&&chance(link.chance??1),where,'延时或概率有误')
  }
}
for(const [id,event] of Object.entries(deck.events)){
  const where='events.'+id
  check(event.message&&event.source?.length===2&&event.source.every(Number.isFinite),where,'缺少描述或位置')
  check(event.weight>=0,where,'权重不能为负')
  checkEffects(event.effects,where)
  for(const rule of event.reactions||[]){
    check(positive(rule.weight)&&rule.drive,where,'反应缺少权重或性格字段')
    check(rule.action==='continue'||tasks[rule.action]&&positive(rule.seconds),where,'无效反应 '+rule.action)
    check(!rule.at||validPoint(rule.at),where,'不可到达的反应位置 '+rule.at)
    checkEffects(rule.effects,where)
  }
}
check(chance(night.extraChance),'night','extraChance 应在 0 到 1 之间')
check(Number.isInteger(night.limit)&&night.limit>=1,'night','limit 应为正整数')
for(const [key,trait] of Object.entries(night.traits)){
  const where='night.traits.'+key
  check(positive(trait.weight)&&trait.label,where,'缺少名称或有效权重')
  check(!icon(trait.icon).includes('undefined'),where,'未知图标 '+trait.icon)
  const error=invalidTrait(trait)
  if(error){check(false,where,error);continue}
  for(const k of trait.excludes||[])check(night.traits[k]&&k!==key,where,'互斥项不存在或引用自身 '+k)
  check(Object.values(profiles).some(p=>supports(p,trait)),where,'没有满足全部约束的角色')
}
for(const slot of slots){
  check(night.cast[slot]?.length,'night.cast','空角色槽 '+slot)
  check(chance(night.risk[slot]),'night.risk',slot+' 几率应在 0 到 1 之间')
  for(const id of night.cast[slot]||[]){
    const p=profiles[id],d=p.dialogue
    if(p.life){
      check(Object.hasOwn(careers,p.life.career),id,'职业经历不存在')
      if('fixedFlaw' in p.life)check(flawIds.includes(p.life.fixedFlaw),id,'固定缺点不存在')
      for(const k in motives)check(Number.isInteger(p.life[k])&&chance(p.life[k]/100),id,motives[k]+'应在 0 到 100 之间')
      for(const [k,role] of Object.entries(p.life.ties||{})){
        check(slots.includes(k)&&slot!==k&&['spouse','child','parent'].includes(role),id,'亲属关联无效 '+k)
      }
    }
    if(p.equipment?.includes('rifle'))check(canPerform(p,'clean'),id,'持枪者缺少枪械技能')
    check(validSkills(p.skills??{}),id,'人物技能不存在或等级无效')
    try{
      for(const visit of routeFor(p)){
        const where=id+'.visits.'+visit.location
        const frame=visit.portrait
        check(/^[a-zA-Z0-9_-]+$/.test(frame.shot)&&existsSync('public/art/'+frame.shot+'.webp'),where,'缺少复查画面')
        check(visit.label&&(!visit.time||/^\d\d:\d\d$/.test(visit.time)),where,'缺少地点或时间')
        check(d[visit.opening]?.seen?.includes(visit.location),where,'开场白需要对应地点')
        for(const topic of visit.topics)check(d[topic]?.prompt,where,'复查话题不存在 '+topic)
        for(const box of Object.values(frame.evidence||{}))check(box.length===4&&box.every(Number.isFinite)&&box[0]<box[2]&&box[1]<box[3],where,'观察区域无效')
      }
    }catch(error){check(false,id,error.message)}
    const guest=slot==='gu'
    check(guest===(p.identity.job==='guest'),id,'guest 角色和接待位置不匹配')
    check(p.identity.name&&p.identity.title&&p.identity.background&&p.identity.sex,id,'缺少身份、性别或背景')
    check(slots.includes(p.appearance.model)&&existsSync('public/art/'+p.appearance.model+'-turn.webp'),id,'缺少可用模型')
    if(slot!=='zhou'){
      check(p.routine.length,id,'缺少日程')
      for(const k of ['portrait','hands'])check(shots.includes(p.appearance[k]),id,'未找到近景 '+k)
    }
    if(guest)check(p.documents?.issuer&&p.documents?.date&&p.documents?.occupation,id,'缺少证件资料')
    for(const key of ['tempo','fitness','patience'])check(positive(p.personality[key]),id,key+' 应为正数')
    for(const key of ['length','sway','arm','stance','offset'])check(Number.isFinite(p.animation[key]),id,'缺少动作参数 '+key)
    const tread=p.animation.tread
    if(tread!==undefined)check(Number.isInteger(tread)&&tread>=0&&tread<=100,id,'落脚轻重必须是 0 至 100 的整数')
    for(const key of p.personality.likes)check(tasks[key],id,'喜好引用了未知动作 '+key)
    for(const phase of ['routine','afterAdmission']){
      const schedule=p[phase]||[]
      const outside=guest&&phase==='routine'
      for(const [i,entry] of schedule.entries()){
        const where=id+'.'+phase+'['+i+']'
        if(entry.seat&&!seats[entry.seat]){check(false,where,'未知座位 '+entry.seat);continue}
        const job=station(entry)
        if(phase==='afterAdmission'){
          check(p.visits?.some(v=>!v.time&&v.location===job.location),where,'缺少当前地点的复查镜头 '+job.location)
        }
        checkEffects(job.effects,where)
        for(const rule of job.after||[]){
          check(positive(rule.weight)&&schedule.filter(r=>r.key===rule.to).length===1,where,'无效的分支 '+rule.to)
          check(!rule.heard||d[rule.heard],where,'未知的对话条件 '+rule.heard)
        }
        check(outside?validPoint(job.at,porch):reachable(job.at),where,(outside?'未放行来客须在门廊等候 ':'目的地无法到达 ')+job.at)
        check(positive(job.seconds)&&Number.isFinite(job.face),where,'朝向或时长有误')
        check(canPerform(p,job.action),where,'动作不存在或技能不足 '+job.action)
        check(!job.travel||canPerform(p,job.travel),where,'移动动作不存在或技能不足')
      }
    }
    for(const k of [...p.opening,'annoyed','leave',...(guest?['hello','wait','rush','last','price','sign']:['duty']),...(slot!=='zhou'?['hello']:[])]){
      check(d[k],id,'缺少必要话题 '+k)
    }
    for(const [hook,script] of Object.entries({base:d,...p.deviations})){
      if(hook!=='base')check(Object.values(night.traits).some(t=>t.storyHook===hook),id,'无散点引用 '+hook)
      for(const [topic,line] of Object.entries(script)){
        const where=[id,hook,topic].join('.')
        checkEffects(line.effects,where)
        check(d[topic],where,'没有正常版本')
        for(const ref of [...line.leads||[],...line.heard||[]])check(d[ref],where,'话题不存在 '+ref)
        for(const f of line.facts||[])check(p.facts.includes(f),where,'缺少背景事实 '+f)
        if(line.shot)check(shots.includes(line.shot)&&existsSync('public/art/'+line.shot+'.webp'),where,'未找到镜头 '+line.shot)
        for(const v of [line,line.repeat].filter(Boolean)){
          check(typeof v.text==='string'&&v.text.trim(),where,'缺少台词')
          count++
        }
      }
    }
  }
}
for(const msg of faults)console.error(msg)
console.log(Object.keys(profiles).length+' 份剧本 · '+count+' 条台词 · '+Object.keys(night.traits).length+' 种散点 · '+faults.length+' 个问题')
if(faults.length)process.exitCode=1
