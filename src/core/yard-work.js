import {sites} from './grounds.js'
import {change,canPay} from './provisions.js'
import {recordChange} from './relationships.js'
import {sceneFact} from './recollections.js'

// Shared outbuildings. A job is paid for only at its physical completion.
export const chores={
  pick:{site:'garden',task:'search',seconds:4,effort:3,give:{food:1},fact:'在菜畦摘了一篮青菜。'},
  water:{site:'garden',task:'wash',seconds:4,effort:2,cost:{water:1},fact:'给菜畦浇了水。'},
  straw:{site:'barn',task:'search',seconds:3,effort:2,fact:'从谷棚抱了一捆干草出来。'},
  wood:{site:'barn',task:'inspect',seconds:5,effort:4,give:{wood:1},fact:'从谷棚后墙搬了些干柴。'},
  feed:{site:'pen',task:'tend',seconds:4,effort:3,needs:'straw',fact:'把干草填进牛槽，给鸡鸭撒了碎谷。'},
  eggs:{site:'pen',task:'search',seconds:3,effort:1,needs:'feed',give:{food:1},fact:'在鸡舍捡了鸡蛋。'},
  latch:{site:'gate',task:'watch',seconds:2,effort:1,fact:'试了试铁门，确认门闩插稳了。'}
}
export const duties=site=>Object.keys(chores).filter(id=>chores[id].site===site)
export const today=s=>s.life.plan.chores||{}
export function obstacle(s,p,id){
  const job=Object.hasOwn(chores,id)&&chores[id]
  if(!job||!p||p.absent||p.private||p.zone!=='yard'||p.walking||p.serving||p.holding||p.active||s.ending)return 'away'
  const [x,y]=sites[job.site].at
  if(Math.hypot(x-p.x,y-p.y)>36)return 'away'
  if(today(s)[id])return 'done'
  if(job.needs&&!today(s)[job.needs])return 'need'+job.needs
  if(id==='latch'&&s.guest==='waiting')return 'waiting'
  if(id==='pick'&&s.life.gardenDry)return 'dry'
  if(job.cost&&!canPay(s,job.cost))return 'waterLow'
  if(s.people[p.id].energy<job.effort)return 'tired'
  return ''
}
export function finishChore(s,w,p,id,day){
  if(day!==s.day||obstacle(s,p,id))return false
  const job=chores[id],stats=s.people[p.id]
  const before=Math.round(stats.energy)
  if(job.cost)change(s,job.cost,-1)
  if(job.give)change(s,job.give)
  stats.energy-=job.effort
  recordChange(s,p,'chore',[{key:'energy',from:before,to:Math.round(stats.energy)}])
  const log=s.life.plan.chores??={}
  log[id]={by:p.id,minute:s.minute}
  if(id==='pick')s.life.gardenDry=!log.water
  if(id==='water')s.life.gardenDry=false
  if(id==='latch')w.events.facts.add('latched')
  sceneFact(s,w,p,job.fact)
  return true
}
