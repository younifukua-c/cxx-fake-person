import {sites} from './grounds.js'
import {change,canPay,spendEnergy} from './provisions.js'
import {recordChange} from './relationships.js'
import {sceneFact} from './recollections.js'
import {stops} from './room.js'
import {canSpear,nextRun} from './river.js'
import {whittledTool} from './branch-craft.js'

// Shared outbuildings. A job is paid for only at its physical completion.
export const chores={
  draw:{site:'river',task:'tend',seconds:2.7,effort:3,fact:'从河湾提了一桶水，等回厨房烧开。'},
  boil:{site:'kitchen',task:'tend',seconds:5,effort:1,cost:{wood:1},give:{water:3},fact:'在灶上把河水烧开，收进了净水罐。'},
  spear:{site:'fishing',task:'tend',seconds:1.6,effort:4,give:{food:2},fact:'在浅滩叉到了一条鱼。'},
  split:{site:'woodlot',task:'tend',seconds:4.2,effort:6,give:{wood:3},fact:'沿河走到柴墩，劈好了一摞木柴。'},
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
  if(!job||!p||p.absent||p.private||p.zone!==(job.site==='kitchen'?'hall':'yard')||p.walking||p.serving||p.holding||p.cupId||p.cupMotion||p.active||s.ending)return 'away'
  const [x,y]=job.site==='kitchen'?stops.mother:sites[job.site].at
  if(Math.hypot(x-p.x,y-p.y)>36)return 'away'
  if(id!=='spear'&&today(s)[id])return 'done'
  if(id==='draw'&&s.life.riverBucket)return 'bucketFull'
  if(id==='boil'&&!s.life.riverBucket)return 'bucketEmpty'
  if(job.needs&&!today(s)[job.needs])return 'need'+job.needs
  if(id==='latch'&&s.guest==='waiting')return 'waiting'
  if(job.cost&&!canPay(s,job.cost))return id==='boil'?'noWood':'waterLow'
  if(s.people[p.id].energy<job.effort)return 'tired'
  return ''
}
export function finishChore(s,w,p,id,day,strike){
  if(day!==s.day||obstacle(s,p,id))return false
  const last=today(s)[id]
  if(id==='spear'&&(last?.quiet>0||strike?.caught!==true||!canSpear(strike.tool)||
    (strike.tool?.source==='sapling'&&!whittledTool(s.life,p))||
    (strike.run??0)!==(last?.count??0)))return false
  const job=chores[id],stats=s.people[p.id]
  const before=Math.round(stats.energy)
  if(job.cost)change(s,job.cost,-1)
  if(job.give)change(s,job.give)
  if(id==='draw'||id==='boil')s.life.riverBucket=id==='draw'
  spendEnergy(stats,job.effort)
  recordChange(s,p,'chore',[{key:'energy',from:before,to:Math.round(stats.energy)}])
  const log=s.life.plan.chores??={}
  log[id]={by:p.id,minute:s.minute}
  if(id==='spear')Object.assign(log[id],nextRun(s.seed,day,last))
  if(id==='latch')w.events.facts.add('latched')
  sceneFact(s,w,p,job.fact)
  return true
}
