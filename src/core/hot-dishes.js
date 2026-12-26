import {settled} from './gait.js'
import {kitchenLayout} from './kitchen-layout.js'
import {currentMeal,foodTemperature,surface} from './temperature.js'
import {sceneFact,witness} from './recollections.js'

// A unit is a pair. Towels are folded dry, never single wet tea towels.
// Availability comes from what people have actually taken off the rail.
export const protection=['amber','blue','towel']
export const rack=kitchenLayout.mitts
export const pot=kitchenLayout.stir
const place=[972,312]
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
  table:{at:place,face:2.3,task:'carry',wait:1,label:'端菜上桌'},
  return:{at:rack,face:-1.65,task:'inspect',wait:1.1,label:'归还防烫用品'}
}
function next(s,job,phase){
  job.phase=phase
  job.since=s.minute
  job.until=null
}
function begin(s,w,m,cook){
  const hero=w.player.person
  if(!m.volunteer&&hero.walking&&hero.zone==='hall'&&hero.x<876&&hero.y<246)return
  const helping=m.volunteer&&hero.zone==='hall'&&!hero.absent&&!hero.private&&!hero.holding&&!hero.cupId&&!hero.cupMotion&&!hero.reserved&&
    !hero.focus&&!hero.rising&&!hero.exchange&&!hero.active
  const p=helping?hero:cook
  if(p.focus||p.reserved||p.active||p.rising||p.signal||p.zone!=='hall'||p.holding||p.cupId||p.cupMotion)return
  const job=m.service={who:p.id}
  next(s,job,needsProtection(surface(s,'pot'))?'rack':'pot')
}
// Movement uses the usual furniture paths. Only a planted, facing actor
// may take an item, lift the bowl or finish serving it.
export function serveMeal(s,w,m,cook){
  if(!m.service){
    if(m.ready!=null||(!m.volunteer&&s.minute<m.finished+2))return
    begin(s,w,m,cook)
  }
  const job=m.service
  if(!job)return
  const h=w.people[job.who],p=h.person
  if(p.absent||p.private||p.zone!=='hall'||!s.people[p.id].home||!s.people[p.id].alive){
    stopService(w,m)
    return
  }
  if(p.serving!==job.phase){
    h.stop()
    p.reserved=true
    p.serving=job.phase
    p.serveProgress=0
    p.heatGear=job.gear||null
    p.dailyLabel=stages[job.phase].label
    p.dailyTarget=null
    h.go(stages[job.phase].at,null,job.phase==='table')
  }
  const stage=stages[job.phase]
  const distance=Math.hypot(p.x-stage.at[0],(p.y-stage.at[1])*2.18)
  // At an occupied place setting use the adjacent stretch of table.
  const nearby=distance<=(job.phase==='table'?48:36)
  if(nearby&&p.blocker&&p.walking)h.stop()
  if(p.walking||!nearby){
    // Replan if a seat change, traffic or a save interrupted the route.
    if(!p.walking||s.minute-job.since>18){
      h.go(stage.at,null,job.phase==='table')
      job.since=s.minute
    }
    return
  }
  p.target=stage.face
  if(!settled(p))return
  p.task=stage.task
  job.until??=s.minute+stage.wait
  p.serveProgress=Math.min(1,1-(job.until-s.minute)/stage.wait)
  if(s.minute<job.until)return
  if(job.phase==='rack'){
    const temp=surface(s,'pot')
    const folded=m.volunteer==='towel'||!m.volunteer&&m===s.life.plan.meals[1]
    if(!takeGear(w,p,temp,folded)){
      p.dailyLabel='等锅边凉一点'
      return
    }
    job.gear=p.heatGear
    if(job.gear)sceneFact(s,w,p,job.gear==='towel'?'取了叠好的干巾。':'戴上防烫手套。')
    next(s,job,'pot')
  }else if(job.phase==='pot'){
    const temp=surface(s,'pot')
    if(needsProtection(temp)&&!p.heatGear){next(s,job,'rack');return}
    const seen=p===w.player.person||witness(w.player.person,p)
    m.lift={who:p.id,at:s.minute,gear:p.heatGear||null,contact:temp,seen}
    p.task='carry'
    const method=!p.heatGear?'等碗凉了些才端走':p.heatGear==='towel'?'用干巾垫着端走':'戴着防烫手套端走'
    sceneFact(s,w,p,method+'了'+m.dish+'。')
    next(s,job,'table')
  }else if(job.phase==='table'){
    m.heat={time:s.minute,value:foodTemperature(s,m)}
    m.ready=s.minute
    p.task='idle'
    sceneFact(s,w,p,'把'+m.dish+'端上了桌。')
    if(p.heatGear)next(s,job,'return')
    else stopService(w,m)
  }else stopService(w,m)
}
