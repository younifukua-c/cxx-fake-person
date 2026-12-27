import {settled} from './gait.js'
import {kitchenLayout} from './kitchen-layout.js'
import {currentMeal,foodTemperature,surface} from './temperature.js'
import {sceneFact,sound,witness} from './recollections.js'

// A unit is a pair. Towels are folded dry, never single wet tea towels.
// Availability comes from what people have actually taken off the rail.
export const protection=['amber','blue','towel']
export const rack=kitchenLayout.mitts
export const pot=kitchenLayout.stir
const place=[972,316]
export const needsProtection=temp=>temp>=48
export function availableGear(w){
  return protection.filter(item=>!w.all.some(p=>p.heatGear===item))
}
export function takeGear(w,p,temp,preferTowel=false){
  if(p.heatGear||!needsProtection(temp))return true
  const free=availableGear(w)
  const item=preferTowel&&free.includes('towel')?'towel':free[0]
  if(!item)return false
  p.heatGear=item
  return true
}
export function volunteer(s,w,how){
  const m=currentMeal(s),hero=w.player.person
  if(!m||m.ready!=null||m.service||hero.zone!=='hall'||hero.private||hero.absent||
    hero.holding||hero.cupId||hero.cupMotion||hero.reserved||hero.transfer||!['auto','towel','cancel'].includes(how))return false
  m.volunteer=how==='cancel'?null:how
  return true
}
function release(h){
  const p=h.person
  if(!p.serving)return
  h.stop()
  p.reserved=false
  p.serving=null
  p.serveProgress=0
  p.heatGear=null
  p.dailyTarget=null
  p.dailyLabel=''
}
export function stopService(w,m){
  if(m?.clear){
    release(w.people[m.clear.who])
    delete m.clear
  }
  const job=m?.service
  if(!job)return
  const h=w.people[job.who],p=h.person
  const clearAisle=h===w.player&&p.serving&&!p.absent&&!p.private&&p.zone==='hall'&&p.x<862&&p.y<243
  release(h)
  // The galley is one person wide. Step out at the fridge after returning
  // the mitts or yielding to the cook. Any new movement can override this.
  if(clearAisle)h.go([1025,283])
  m.service=null
  m.volunteer=null
}
const stages={
  rack:{at:rack,face:-1.65,task:'inspect',wait:1.4,label:'去拿防烫用品'},
  pot:{at:pot,face:-1.94,task:'inspect',wait:1.1,label:'从灶台端菜'},
  table:{at:place,face:2.13,task:'serve',wait:1.7,label:'端菜上桌'},
  collect:{at:place,face:2.13,task:'inspect',wait:1.5,label:'收拾碗筷'},
  sink:{at:kitchenLayout.wash,face:-2.17,task:'carry',wait:1.2,label:'收拾碗筷'},
  return:{at:rack,face:-1.65,task:'inspect',wait:1.1,label:'归还防烫用品'}
}
function next(now,job,phase){
  job.phase=phase
  job.since=now
  job.until=null
}
function servingProgress(job,now){
  const progress=job.until==null?0:1-(job.until-now)/stages[job.phase].wait
  return Math.max(job.gripped?.5:0,Math.min(1,progress))
}
// A saved gesture already at its station must keep its grip on the first
// frame. Only a new approach asks the walker to start another route.
export function servingPose(p,job,now){
  p.reserved=true
  p.serving=job.phase
  p.serveProgress=servingProgress(job,now)
  p.heatGear=job.gear||null
  p.dailyLabel=stages[job.phase].label
  p.dailyTarget=null
}
function approach(h,job){
  const stage=stages[job.phase]
  h.stop()
  servingPose(h.person,job,job.since)
  h.go(stage.at,null,job.phase==='table'||job.phase==='sink')
}

function reached(s,w,h,job,now){
  const p=h.person,stage=stages[job.phase]
  if(p.serving!==job.phase)approach(h,job)
  const distance=Math.hypot(p.x-stage.at[0],(p.y-stage.at[1])*2.18)
  const nearby=distance<=(stage.at===place?12:36)
  if(nearby&&p.walking&&(p.blocker||job.until!=null))h.stop()
  // The player can stand on the only landing. Keep the bowl in hand,
  // ask once after a pause, then wait for the player to step aside.
  if(p.blocker!==w.player.person.id||nearby)delete job.blockedAt
  else if(!job.asked&&(job.phase==='table'||job.phase==='sink')){
    job.blockedAt??=now
    if(now-job.blockedAt>=2){
      sound(s,w,'call',p,'借过一下，我手上端着碗呢。',p.id)
      job.asked=true
    }
  }
  if(p.walking||!nearby){
    if(!p.walking||now-job.since>18){
      approach(h,job)
      job.since=now
    }
    return false
  }
  p.target=stage.face
  if(!settled(p))return false
  p.task=stage.task
  if(job.notBefore>s.minute)return false
  job.until??=now+stage.wait
  p.serveProgress=servingProgress(job,now)
  return now>=job.until
}

// The shared dish stays on its trivet until the collector has both hands on
// it. The return trip is separate from serving and can resume after a save.
export function clearTable(s,w,m,cook,now=s.minute){
  if(m.atSink!=null)return true
  const h=w.people[cook.id]
  if(!m.clear){
    if(cook.active||cook.reserved||cook.focus||cook.signal||cook.rising||cook.cupId||cook.cupMotion||cook.holding)return false
    m.clear={who:cook.id}
    if(s.day>1)m.clear.notBefore=m.ready+52
    next(now,m.clear,'collect')
  }
  const finished=reached(s,w,h,m.clear,now)
  if(m.clear.phase==='collect'&&!m.clear.gripped&&cook.serveProgress>=.5){
    m.collected=s.minute
    m.clear.gripped=true
  }
  if(!finished)return false
  if(m.clear.phase==='collect'){
    next(now,m.clear,'sink')
    delete m.clear.gripped
    delete m.clear.notBefore
    approach(h,m.clear)
    return false
  }
  release(h)
  m.atSink=s.minute
  delete m.clear
  cook.task='dishes'
  return true
}
function begin(s,w,m,cook,now){
  const hero=w.player.person
  if(!m.volunteer&&hero.walking&&hero.zone==='hall'&&hero.x<876&&hero.y<246)return
  const helping=m.volunteer&&hero.zone==='hall'&&!hero.absent&&!hero.private&&!hero.holding&&!hero.cupId&&!hero.cupMotion&&!hero.reserved&&
    !hero.focus&&!hero.rising&&!hero.exchange&&!hero.active
  const p=helping?hero:cook
  if(p.focus||p.reserved||p.active||p.rising||p.signal||p.zone!=='hall'||p.holding||p.cupId||p.cupMotion)return
  const job=m.service={who:p.id}
  next(now,job,needsProtection(surface(s,'pot'))?'rack':'pot')
}
// Movement uses the usual furniture paths. Only a planted, facing actor
// may take an item, lift the bowl or finish serving it.
export function serveMeal(s,w,m,cook,now=s.minute){
  if(!m.service){
    if(m.ready!=null||(!m.volunteer&&s.minute<m.finished+(s.day===1?0:2)))return
    begin(s,w,m,cook,now)
  }
  const job=m.service
  if(!job)return
  const h=w.people[job.who],p=h.person
  if(p.absent||p.private||p.zone!=='hall'||!s.people[p.id].home||!s.people[p.id].alive){
    stopService(w,m)
    return
  }
  if(!reached(s,w,h,job,now))return
  if(job.phase==='rack'){
    const temp=surface(s,'pot')
    const folded=m.volunteer==='towel'||!m.volunteer&&m===s.life.plan.meals[1]
    if(!takeGear(w,p,temp,folded)){
      p.dailyLabel='等锅边凉一点'
      return
    }
    job.gear=p.heatGear
    if(job.gear)sceneFact(s,w,p,job.gear==='towel'?'取了叠好的干巾。':'戴上防烫手套。')
    next(now,job,'pot')
  }else if(job.phase==='pot'){
    const temp=surface(s,'pot')
    if(needsProtection(temp)&&!p.heatGear){next(now,job,'rack');return}
    const seen=p===w.player.person||witness(w.player.person,p)
    m.lift={who:p.id,at:s.minute,gear:p.heatGear||null,contact:temp,seen}
    p.task='carry'
    const method=!p.heatGear?'等碗凉了些才端走':p.heatGear==='towel'?'用干巾垫着端走':'戴着防烫手套端走'
    sceneFact(s,w,p,method+'了'+m.dish+'。')
    next(now,job,'table')
    approach(h,job)
  }else if(job.phase==='table'){
    m.heat={time:s.minute,value:foodTemperature(s,m)}
    m.ready=s.minute
    p.task='idle'
    sceneFact(s,w,p,'把'+m.dish+'端上了桌。')
    if(p.heatGear){
      next(now,job,'return')
      approach(h,job)
    }else stopService(w,m)
  }else stopService(w,m)
}
