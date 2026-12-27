import {toiletThreshold} from './body-needs.js'
import {minutesPerSecond} from './household-plan.js'
import {sites} from './grounds.js'
import {bathroomEntry} from './estate-layout.js'
import {primaryBathroom} from './wash-layout.js'
import {inPrimaryBath} from './primary-bath.js'
import {feet} from './walk-plane.js'
import {privyLine,privyExit} from './outhouse.js'
import {sound,remember,sceneFact} from './recollections.js'
import {bathing,bathMode,finishBath,missingDose} from './bath-care.js'

const close=(p,[x,y],r=8)=>Math.hypot(p.x-x,p.y-y)<r

const facilities=['indoor','primary','using']
// The entry is for approaching the menu. Start a private action only at the fixture.
export function washStation(mode,room='indoor'){
  if(room==='primary')return primaryBathroom[bathing(mode)?'tub':mode==='wash'?'basin':'wc'].at
  return bathing(mode)?bathroomEntry.tub:mode==='wash'?bathroomEntry.mirror:bathroomEntry.toilet
}
// Behind the registration counter there is space for one waiting person.
// Other residents wait on the open side, away from the dining aisle.
const insideLine=[[1090,523],[1046,667],[959,693],[869,716]]
const primaryLine=[[287,404],[356,394],[425,379],[461,321]]
const primaryExit=[189,490]
export const washing=(plan,id)=>facilities.map(k=>plan[k]).find(a=>a?.id===id)
export const queued=(plan,id)=>!!(plan.queue.includes(id)||plan.indoorQueue?.includes(id)||plan.primaryQueue?.includes(id))

// Morning hand washing uses the same facilities as a later urgent visit.
// Preserve player control, a scheduled first-night meeting and hot dishes.
export function personalCare(s,w,p){
  const {plan,guard,listenSeconds}=s.life
  if(p===w.player.person||s.day===1&&p.daily||p.private||p.arriving||p.recovery||p.focus||p.reserved||p.exchange||
    p.cupId||p.cupMotion||p.tidying||p.serving||p.active||p.holding||p.transfer||p.signal||p.reaction||
    p.rising||p.doorAction||queued(plan,p.id)||washing(plan,p.id)||guard===p.id&&listenSeconds>0)return
  const stats=s.people[p.id]
  const morning=s.day>1&&!plan.washed.includes(p.id)
  const urge=Math.max(stats.bladder,stats.bowel)
  const toilet=urge>=toiletThreshold(stats)
  if(!morning&&!toilet&&stats.cleanliness>15+p.nature.caution*.27)return
  if(!morning&&plan.meals.some(m=>!m.done&&s.minute>=m.start-17&&
    (m.cook===p.id||m.service?.who===p.id||m.calls?.helper?.id===p.id||m.ready&&s.minute<m.ready+52)))return
  // A walk to the west edge and back is much longer than waiting for
  // someone to wash. Reserve the detour for urgent visits with a long line.
  const crowded=!!plan.indoor&&(plan.indoorQueue?.length??0)>=2
  const inside=p.zone==='hall'&&!(toilet&&crowded&&!plan.using&&!plan.queue.length)
  const enSuite=inside&&inPrimaryBath(p.x,feet(p))
  requestWash(s,p.id,enSuite?'primary':inside,toilet?'toilet':'wash')
}

export function requestWash(s,id,inside=false,mode='toilet'){
  const plan=s.life?.plan,p=s.people[id]
  if(!plan||!p?.alive||!p.home||p.recovery||queued(plan,id)||washing(plan,id))return false
  if(!['toilet','wash'].includes(mode)&&(!inside||!bathing(mode)||missingDose(s.life,mode,inside)))return false
  const line=inside==='primary'?(plan.primaryQueue??=[]):inside?(plan.indoorQueue??=[]):plan.queue
  line.push(id)
  ;(plan.purpose??={})[id]=mode
  return true
}
export function leaveQueue(plan,id){
  if(!queued(plan,id))return false
  for(const list of [plan.queue,plan.indoorQueue,plan.primaryQueue]){
    const i=list?.indexOf(id)
    if(i>=0)list.splice(i,1)
  }
  if(plan.purpose)delete plan.purpose[id]
  return true
}
export function deodorize(s,id){
  const plan=s.life.plan
  if(s.minute>=plan.airUntil||plan.queue[0]!==id||plan.smelled!==plan.airUntil)return false
  plan.airUntil=s.minute
  remember(s,id,id,'我在外厕门口喷了除臭剂。','self')
  return true
}
function finish(s,w,key,p){
  const plan=s.life.plan,active=plan[key],inside=key!=='using'
  plan[key]=null
  p.private=false
  p.dailyLabel=''
  if(p.absent)return
  if(!plan.washed.includes(p.id))plan.washed.push(p.id)
  const place=key==='primary'?'主卫':inside?'卫生间':'外厕'
  const site=inside?sites.indoor:sites.shed
  const toilet=active.mode==='toilet'||!active.mode
  if(toilet){
    const [x,y]=inside?washStation('toilet',key):site.at
    sound(s,w,'flush',{x,y,zone:inside?'hall':'yard'},place+'传来冲水声',p.id)
    if(!inside&&active.long)plan.airUntil=s.minute+9
  }
  const record=(plan.hygiene??={})[p.id]??={}
  const stats=s.people[p.id]
  const bath=finishBath(s.life,stats,record,active.mode,s.minute,key)
  record.facility=key
  if(!bath)stats.cleanliness=Math.min(100,stats.cleanliness+68)
  record.wash=s.minute
  if(toilet){
    record.toilet=s.minute
    stats.bladder=0
    if(active.long)stats.bowel=0
  }
  plan.hygiene[p.id]=record
  sceneFact(s,w,p,bath?bathMode(active.mode).result:'洗过手，从'+place+'出来了。')
  if(p===w.player.person){
    p.task='idle'
    if(key==='primary'&&plan.primaryQueue?.length)w.player.go(primaryExit)
    if(key==='indoor'&&plan.indoorQueue?.length)w.player.go(bathroomEntry.at)
    if(!inside&&plan.queue.length)w.player.go(privyExit)
  }else if(s.day===1&&inside){
    p.daily=false
    p.dailyTarget=null
    w.people[p.id].resume()
  }
}
export function washroom(s,w,team,go,dt){
  const plan=s.life.plan,now=s.minute
  for(const key of facilities){
    const inside=key!=='using',primary=key==='primary'
    const active=plan[key]
    if(active){
      const p=w.people[active.id].person
      // Time skips count. A wash can still finish at its usual pace
      // when the estate clock stops at the last minute of the day.
      active.elapsed=Math.max(now-active.started,(active.elapsed??0)+dt*minutesPerSecond)
      if(now>=active.until||active.elapsed>=active.until-active.started||p.absent)finish(s,w,key,p)
    }
    const line=primary?plan.primaryQueue:inside?plan.indoorQueue:plan.queue
    if(!line?.length)continue
    const zone=inside?'hall':'yard'
    const at=inside?sites.indoor.at:sites.shed.at
    for(const id of [...line])if(!team.some(p=>p.id===id))leaveQueue(plan,id)
    for(const [index,id] of line.entries()){
      const h=w.people[id],p=h.person,player=h===w.player
      if(!inside&&!index&&plan.airUntil>now&&p.zone===zone&&close(p,at,135)&&plan.smelled!==plan.airUntil){
        plan.smelled=plan.airUntil
        const spray=!player&&p.nature.caution>=65
        const text=spray?'门口味道有点重，我喷点除臭剂。':'味道还没散，等一会儿。'
        remember(s,id,id,text,'self')
        sound(s,w,'call',p,text,id)
        if(spray)deodorize(s,id)
      }
      // Let the previous user walk out before sending anyone else down
      // the single doorway, even after their private action has ended.
      const clearing=primary&&team.some(q=>q!==p&&q.zone==='hall'&&inPrimaryBath(q.x,feet(q),61))
      const wait=!!plan[key]||index>0||clearing||!inside&&plan.airUntil>now
      const mode=plan.purpose?.[id]||'toilet'
      const destination=inside?washStation(mode,key):at
      const positions=primary?primaryLine:inside?insideLine:privyLine
      const point=wait?positions[Math.min(index,positions.length-1)]:destination
      if(player){
        if(p.zone!==zone){leaveQueue(plan,id);break}
        if(!p.walking&&!close(p,point))h.go(point)
        if(wait||p.walking||p.rising||!close(p,point))continue
      }else{
        const key=wait?'wait-'+index:inside?'inside-'+mode:'outside'
        const arrived=go(w,h,zone,'wash-'+key,point,'wash',inside&&!wait?-1.8:2.8,wait?'在排队':'洗漱')
        if(!arrived||wait)continue
        if(!close(p,point)){p.dailyTarget=null;continue}
      }
      leaveQueue(plan,id)
      if(bathing(mode)&&(!inside||missingDose(s.life,mode,key)||p.cupId||p.holding||p.serving))break
      const stats=s.people[id]
      const long=mode==='toilet'&&stats.bowel>=toiletThreshold(stats)*.62
      const span=bathMode(mode)?.minutes??(mode==='wash'?4:long?14:8)
      plan[key]={id,mode,started:now,until:now+span,long}
      p.private=true
      p.dailyLabel=bathMode(mode)?.label??(mode==='wash'?'正在洗手':'正在如厕')
      break
    }
  }
}
