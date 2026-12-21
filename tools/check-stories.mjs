import {existsSync} from 'node:fs'
import {night,profiles,actions} from '../src/characters.js'
import {tasks} from '../src/humans.js'
import {level} from '../src/room.js'
import {shots} from '../src/lens.js'
import {icon} from '../src/icons.js'
import {deck} from '../src/events.js'

let count=0
const faults=[]
const check=(pass,where,message)=>{if(!pass)faults.push(where+' · '+message)}
const positive=n=>Number.isFinite(n)&&n>0
const chance=n=>Number.isFinite(n)&&n>=0&&n<=1
const validPoint=at=>Array.isArray(at)&&at.length===2&&at.every(Number.isFinite)&&level.walkable(at)
const slots=['zhou','dad','mom','gu']
const traitKeys=['label','weight','storyHook','icon','stutter','fingers','reaction','hesitation','facts','excludes']
const effects=['storyHook','stutter','fingers','reaction','hesitation']
const poses=new Set(['clean','watch','warm','cut','stir','serve','carry','idle','wait','inspect','write','radio','phone','listen','look','search','rest','rummage','offer','receive','drink'])
for(const [id,action] of Object.entries(actions)){
  check(action.label&&poses.has(action.pose),id,'动作名称或姿态错误')
  for(const k of ['pace','duration','stride'])check(positive(action[k]??1),id,'无效动作参数 '+k)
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
  check(effects.some(k=>k in trait),where,'缺少表现方式')
  for(const k of Object.keys(trait))check(traitKeys.includes(k),where,'未知属性 '+k)
  for(const k of trait.excludes||[])check(night.traits[k],where,'互斥项不存在 '+k)
  if('fingers' in trait)check(trait.fingers===6,where,'现有手部只支持多一指')
  if('stutter' in trait)check(trait.stutter>0&&trait.stutter<.42,where,'卡顿时长须在 0 到 0.42 秒之间')
}
for(const slot of slots){
  check(night.cast[slot]?.length,'night.cast','空角色槽 '+slot)
  check(chance(night.risk[slot]),'night.risk',slot+' 几率应在 0 到 1 之间')
  for(const id of night.cast[slot]||[]){
    const p=profiles[id],d=p.dialogue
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
    for(const key of p.personality.likes)check(tasks[key],id,'喜好引用了未知动作 '+key)
    for(const [i,job] of p.routine.entries()){
      const where=id+'.routine['+i+']'
      checkEffects(job.effects,where)
      for(const rule of job.after||[]){
        check(positive(rule.weight)&&p.routine.filter(r=>r.key===rule.to).length===1,where,'无效的分支 '+rule.to)
        check(!rule.heard||d[rule.heard],where,'未知的对话条件 '+rule.heard)
      }
      check(validPoint(job.at),where,'目的地不在可走地板内 '+job.at)
      check(positive(job.seconds)&&Number.isFinite(job.face),where,'朝向或时长有误')
      check(tasks[job.action],where,'未知动作 '+job.action)
      check(!job.travel||actions[job.travel],where,'移动动作不存在')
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
          check(v.text&&v.clip,where,'缺少台词')
          if(v.clip)check(existsSync('public/voice/'+v.clip+'.mp3'),where,'缺少配音 '+v.clip+'.mp3')
          count++
        }
      }
    }
  }
}
for(const msg of faults)console.error(msg)
console.log(Object.keys(profiles).length+' 份剧本 · '+count+' 条台词 · '+Object.keys(night.traits).length+' 种散点 · '+faults.length+' 个问题')
if(faults.length)process.exitCode=1
