import {sites} from './grounds.js'
import {change,canPay,spendEnergy} from './provisions.js'
import {recordChange} from './relationships.js'
import {sceneFact} from './recollections.js'
import {stops} from './room.js'
import {canSpear,nextRun} from './river.js'
import {whittledTool} from './branch-craft.js'
import {feedStatus,feedSpots,placeFeed,takeFeed,returnFeed,scattered} from './livestock.js'
import {barnStops,bundleHeight} from './barn-space.js'
import {depth} from './country-space.js'
import {canFeed,hasHens} from './animal-needs.js'
import {gateNeedsClosing} from './doorways.js'
import {doorSide,latchStand,inDoorSweep} from './door-space.js'
import {holdSupply} from './held-supply.js'

// Shared outbuildings. A job is paid for only at its physical completion.
export const chores={
  draw:{site:'river',task:'tend',seconds:2.7,effort:3,fact:'从河湾提了一桶水，等回厨房烧开。'},
  boil:{site:'kitchen',task:'tend',seconds:5,effort:1,cost:{wood:1},give:{water:3},fact:'在灶上把河水烧开，收进了净水罐。'},
  spear:{site:'fishing',task:'tend',seconds:1.6,effort:4,give:{food:2},fact:'在浅滩叉到了一条鱼。'},
  split:{site:'woodlot',task:'tend',seconds:4.2,effort:6,give:{wood:3},fact:'沿河走到柴墩，劈好了一摞木柴。'},
  straw:{site:'barn',task:'handleItem',seconds:1.35,effort:2,take:'hay',fact:'从谷仓抱起一捆干草。'},
  grain:{site:'barn',task:'handleItem',seconds:1.15,effort:1,take:'grain',fact:'从谷袋里舀出一份碎谷。'},
  returnHay:{site:'barn',task:'handleItem',seconds:1,effort:0,put:'hay',fact:'把干草放回草堆。'},
  returnGrain:{site:'barn',task:'handleItem',seconds:1,effort:0,put:'grain',fact:'把碎谷倒回谷袋。'},
  wood:{site:'barn',task:'inspect',seconds:2.4,effort:4,supply:'wood',give:{wood:1},fact:'从谷仓柴垛搬了些干柴。'},
  feed:{site:'pen',task:'tend',seconds:1.45,effort:2,offer:'hay',fact:'把干草放进了牛槽。'},
  scatter:{site:'pen',task:'tend',seconds:1.25,effort:1,offer:'grain',fact:'在鸡鸭面前撒了一把碎谷。'},
  eggs:{site:'pen',task:'search',seconds:1.45,effort:1,supply:'eggs',give:{food:1},fact:'在鸡舍捡了鸡蛋。'},
  latch:{site:'gate',task:'handleItem',seconds:2,effort:1,fact:'试了试铁门，确认门闩插稳了。'}
}
export const duties=site=>Object.keys(chores).filter(id=>chores[id].site===site)
export const today=s=>s.life.plan.chores||{}
export function hayGripHeight(s,p,id){
  const f=feedStatus(s.life,s.day)
  const count=p.onLoft?f.loftHay:f.floorHay
  return bundleHeight(id==='straw'?count-1:count)
}
export function latchBlock(s,p){
  if(gateNeedsClosing(s.life))return 'closeGateFirst'
  if(p?.zone==='yard'&&doorSide(p,'gate')>0)return 'latchInside'
  // Older saves recorded the check but had no separate physical bolt.
  return today(s).latch&&s.life.gateLatched!==false?'done':''
}
export function choreSpot(id,p){
  if(id==='latch')return latchStand
  const job=chores[id]
  const kind=job.take||job.put
  if(kind)return barnStops[kind==='grain'?'grain':p.onLoft?'loft':'straw']
  if(job.site==='pen')return feedSpots[job.offer||id]
  if(job.site==='barn')return barnStops[id]
  return job.site==='kitchen'?{at:stops.mother}:sites[job.site]
}

// A full hay rack cannot accept more hay, but never blocks the birds.
// Old chore logs describe history only. What is in hand is authoritative.
function feedingBlock(s,job,onLoft){
  const f=feedStatus(s.life,s.day)
  if(job.take==='hay'&&!f.held&&f.stock.hay&&!(onLoft?f.loftHay:f.floorHay)){
    return onLoft?'hayBelow':'hayAbove'
  }
  if(job.take)return f.held?'carrying':!f.stock[job.take]?'emptyFeed':''
  if(job.put)return f.held===job.put?'':'away'
  if(job.offer){
    if(!canFeed(s.life,job.offer))return 'away'
    if(f.held!==job.offer)return job.offer==='hay'?'needstraw':'needgrain'
    return f[job.offer+'Time']!=null?'eating':''
  }
  if(f.held)return 'carrying'
  if(job===chores.eggs&&!hasHens(s.life))return 'away'
  if(job===chores.eggs&&(!today(s).scatter||f.grain===scattered(s.life).length))return 'needscatter'
  return ''
}
export function obstacle(s,p,id){
  const job=Object.hasOwn(chores,id)&&chores[id]
  if(!job||!p||p.absent||p.private||p.zone!==(job.site==='kitchen'?'hall':'yard')||p.walking||p.serving||p.holding||p.cupId||p.cupMotion||p.active||s.ending)return 'away'
  const spot=choreSpot(id,p),[x,y]=spot.at
  const farm=job.site==='barn'||job.site==='pen'
  if(!!p.onLoft!==!!spot.height||Math.hypot(x-p.x,(y-p.y)/(farm||id==='latch'?depth:1))>36)return 'away'
  if(id==='latch'){
    const reason=latchBlock(s,p)
    if(reason)return reason
  }else if(id!=='spear'&&!job.take&&!job.offer&&!job.put&&today(s)[id])return 'done'
  if(farm){
    if(p.houseCarry)return 'carrying'
    const block=feedingBlock(s,job,p.onLoft)
    if(block)return block
  }else if(p.feedCarry&&id!=='latch')return 'carrying'
  if(id==='draw'&&s.life.riverBucket)return 'bucketFull'
  if(id==='boil'&&!s.life.riverBucket)return 'bucketEmpty'
  if(job.needs&&!today(s)[job.needs])return 'need'+job.needs
  if(job.cost&&!canPay(s,job.cost))return id==='boil'?'noWood':'waterLow'
  if(s.people[p.id].energy<job.effort)return 'tired'
  return ''
}
export function finishChore(s,w,p,id,day,strike){
  if(day!==s.day||obstacle(s,p,id))return false
  if(id==='latch'&&w.all.some(other=>other!==p&&inDoorSweep(other,'gate',true)))return false
  const last=today(s)[id]
  if(id==='spear'&&(last?.quiet>0||strike?.caught!==true||!canSpear(strike.tool)||
    (strike.tool?.source==='sapling'&&!whittledTool(s.life,p))||
    (strike.run??0)!==(last?.count??0)))return false
  const job=chores[id],stats=s.people[p.id]
  const carry=job.supply&&p===w.player.person
  if(carry&&!holdSupply(s,p,{kind:job.supply}))return false
  if(job.take&&!takeFeed(s.life,day,job.take,p.onLoft))return false
  if(job.put&&!returnFeed(s.life,day,p.onLoft))return false
  if(job.offer&&!placeFeed(s.life,day,job.offer))return false
  if(job.take||job.offer||job.put)p.feedCarry=s.life.livestock.held
  const before=Math.round(stats.energy)
  if(job.cost)change(s,job.cost,-1)
  if(job.give&&!carry)change(s,job.give)
  if(id==='boil'&&s.life.drinking)s.life.drinking.boiled=job.give.water
  if(id==='draw'||id==='boil')s.life.riverBucket=id==='draw'
  spendEnergy(stats,job.effort)
  recordChange(s,p,'chore',[{key:'energy',from:before,to:Math.round(stats.energy)}])
  const log=s.life.plan.chores??={}
  log[id]={by:p.id,minute:s.minute}
  if(id==='spear')Object.assign(log[id],nextRun(s.seed,day,last))
  if(id==='latch'){
    s.life.gateLatched=true
    w.events.facts.add('latched')
  }
  sceneFact(s,w,p,job.fact)
  return true
}
