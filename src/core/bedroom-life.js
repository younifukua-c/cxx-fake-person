import {bedroomItems,mattresses} from './bedroom-layout.js'
import {earlyRoutine} from './aging.js'
import {depth} from './country-space.js'
import {feet} from './walk-plane.js'
import {draw} from './random.js'
import {remember,sound,witness} from './recollections.js'

const parents=(w,p)=>w.player.person.nature.ties[p.id]==='parent'
const available=(s,p)=>s.people[p.id]?.alive&&s.people[p.id].home&&!p.absent
const resting=(s,p)=>available(s,p)&&s.people[p.id].job==='rest'
const close=(p,[x,y])=>p.zone==='hall'&&Math.hypot(p.x-x,(feet(p)-feet({x,y,zone:'hall'}))/depth)<42
const occupied=(w,id)=>w.all.some(p=>p.bed?.id===id)

export function bedroomState(life){
  return life.bedrooms??={open:{},sleepers:{}}
}
export function bedIssue(s,w,id){
  const p=w.player.person
  if(!mattresses[id]||p.bed||occupied(w,id))return 'occupied'
  if(p.houseCarry||p.cupId||p.cupMotion||p.holding||p.feedCarry||p.transfer||p.serving||p.active||
    Object.values(s.life.gear??{}).some(item=>item.held&&item.id!=='raincoat'))return 'hands'
}
export function needsPermission(w,id){
  return id==='familyBed'&&w.all.some(p=>parents(w,p)&&!p.absent)
}

function lieDown(s,w,p,id,offset=0){
  const data=bedroomState(s.life)
  w.people[p.id].stop()
  p.focus=p.gaze=null
  p.bed=data.sleepers[p.id]={id,offset,at:s.minute}
  p.dailyTarget=null
  p.dailyLabel='睡觉'
  if(p!==w.player.person)p.private=true
}

export function startSleep(s,w,id,confirmed=false){
  const p=w.player.person,issue=bedIssue(s,w,id)
  if(issue)return issue
  if(needsPermission(w,id)&&!confirmed)return 'parents'
  if(p.private||p.recovery||p.seat||p.walking||p.rising||!close(p,bedroomItems[id].at))return 'away'
  lieDown(s,w,p,id,id==='familyBed'?35:0)
  const data=bedroomState(s.life)
  data.plans??={}
  data.last=s.minute
  if(s.life.bodyMinute>s.minute)s.life.bodyMinute=s.minute
  data.elapsed=0
}

function getUp(s,p){
  const data=s.life.bedrooms
  delete data.sleepers[p.id]
  delete p.bed
  p.dailyLabel=''
  p.dailyTarget=null
  p.private=false
}

export function wakePlayer(s,w){
  const p=w.player.person
  if(!p.bed)return false
  getUp(s,p)
  return true
}

// Restore only the occupied places. Movement to an unclaimed spot resumes
// via the same guide as in a live household, never a stored callback.
export function restoreBeds(s,w){
  const data=s.life?.bedrooms
  if(!data)return
  for(const [key,bed] of Object.entries(data.sleepers)){
    const h=w.people[key]
    if(!h||!mattresses[bed.id]||!available(s,h.person)){delete data.sleepers[key];continue}
    h.stop()
    h.person.bed=bed
    h.person.bedPose=1
    if(h!==w.player){h.person.private=true;h.person.daily=true}
  }
}

export function endBedNight(s,w){
  const state=s.life.bedrooms
  if(!state)return
  for(const p of w.all){
    if(!p.bed)continue
    if(p!==w.player.person&&resting(s,p)&&s.life.plan.day<s.day){
      p.bed.wakeDay=s.day
      p.bedPose=1
    }else getUp(s,p)
  }
  state.plans={}
  state.called=false
}

// Independent of who uses a mattress. Age, sleep pressure and a stable personal
// routine set the end of the evening. Finish work before leaving for bed.
export function retiringMinute(s,p){
  const start=1330-Math.round(40*earlyRoutine(p))
  const sleepiness=s.people[p.id].sleepiness??58
  return start+Math.floor(46*draw(s.seed,'retire',s.day,p.id)+(58-sleepiness)*1.15)
}
function finishing(s,p){
  const plan=s.life.plan
  if(p.housework?.tool&&s.life.housekeeping?.active?.who===p.id)return true
  if(p.private||p.recovery||p.active||p.focus||p.exchange||p.reserved||p.reaction||
    p.serving||p.holding||p.cupId||p.rising||p.arriving||p.signal||p.tidying)return true
  if(plan.queue.includes(p.id)||plan.indoorQueue?.includes(p.id)||plan.primaryQueue?.includes(p.id))return true
  return plan.meals.some(m=>m.began!=null&&!m.done&&!m.cleaned&&
    (m.cook===p.id||m.service?.who===p.id||m.calls?.helper?.id===p.id&&!m.ready))
}
// A sleeping person's logical foot point is in the aisle. The person can
// only be identified on the mattress, after entering the room.
const inSight=(p,hero)=>!hero.bed&&witness(p,hero)
function settle(s,w,p,plan,go,i){
  const h=w.people[p.id],hero=w.player.person
  if(plan.search){
    // Wait for a response before looking in the shared living room.
    if(s.minute<plan.called+1&&s.minute<1439)return
    if(!inSight(p,hero)&&!go(w,h,'hall','bed-search',[733,544],'look',.2,'在客厅找人'))return
    plan.search=false
  }
  if(!plan.checked){
    const point=[336,384]
    if(!go(w,h,'hall','bed-check',point,'look',-1.91,'准备睡觉')||!close(p,point))return
    // The test is made from the foot of the bed, facing the pillows.
    if(!witness(p,{zone:'hall',x:262,y:232}))return
    plan.checked=true
    if(hero.bed?.id==='familyBed'){
      plan.saw=true
      remember(s,p.id,hero.id,'睡前回房，看见孩子睡在我们的床上。')
    }
  }
  if(plan.saw&&!plan.id){
    const slots=Object.values(s.life.bedrooms.plans)
    plan.id=['ownBed','spareBed'].find(k=>!occupied(w,k)&&!slots.some(other=>other.id===k))
    if(!plan.id)return
  }
  const id=plan.id??'familyBed'
  if(hero.bed?.id===id){
    if(plan.saw)delete plan.id
    else plan.checked=false
    return
  }
  const at=id==='familyBed'?(i?[276,397]:[427,292]):bedroomItems[id].at
  if(go(w,h,'hall','retire-'+id,at,'rest',-1.7,plan.saw?'去隔壁睡':'回卧室')&&close(p,at))
    lieDown(s,w,p,id,id==='familyBed'?(i?-44:44):0)
}

export function bedtime(s,w,go){
  const hero=w.player.person
  for(const p of w.all){
    if(p.bed?.wakeDay===s.day&&s.minute>=s.life.plan.wake[p.id]){
      getUp(s,p)
      p.private=true // Release via the ordinary morning routine and its wake-up memory.
    }
  }
  if(hero.bed){
    const data=s.life.bedrooms
    const dt=Math.max(0,s.minute-data.last)
    data.last=s.minute
    data.elapsed+=dt
    if(s.minute<1200&&data.elapsed>=60)wakePlayer(s,w)
  }
  if(s.minute<1260)return
  const data=bedroomState(s.life)
  const plans=data.plans??={}
  const pair=w.all.filter(p=>parents(w,p)&&resting(s,p))
  for(const [i,p] of pair.entries()){
    if(p.bed||finishing(s,p))continue
    let plan=plans[p.id]
    if(!plan){
      if(s.minute<retiringMinute(s,p)||p.walking||Object.values(plans).some(job=>!job.checked))continue
      plan=plans[p.id]={}
      if(p.nature.family>=65&&!data.called&&!inSight(p,hero)&&
        draw(s.seed,'goodnight',s.day,p.id)<p.nature.family/100){
        data.called=true
        plan.called=s.minute
        plan.search=true
        p.daily=true
        p.dailyLabel='睡前喊一声'
        sound(s,w,'call',p,'还没睡吗？我准备歇了。',p.id)
      }
    }
    settle(s,w,p,plan,go,i)
  }
}

export function useStorage(life,id){
  const state=bedroomState(life)
  if(!['closet','drawer'].includes(bedroomItems[id]?.kind))return false
  state.open[id]=!state.open[id]
  return true
}
