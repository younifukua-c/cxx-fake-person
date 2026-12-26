import {roll} from './household-plan.js'
import {seats} from './furniture.js'
import {hearthMarks} from './hearth.js'
import {sites} from './grounds.js'
import {habit,matters} from './temperament.js'
import {sceneFact} from './recollections.js'

// Durations are minutes spent at the destination. All interruptions have
// priority over leisure, including a conversation or a trip to the washroom.
const indoor={
  clean:{at:seats.fireside.at,face:seats.fireside.face,seat:'fireside',action:'clean',label:'在炉边擦枪',minutes:10},
  watch:{at:[1195,715],face:-.5,action:'watch',label:'检查门闩',minutes:4},
  prep:{at:[719,351],face:-1.44,action:'inspect',label:'收拾厨房',minutes:13},
  pause:{at:[862,704],face:-2.24,action:'rest',label:'歇口气',minutes:16},
  fire:{...hearthMarks.tend,action:'warm',label:'烤火',minutes:14},
  lookout:{at:[1264,595],face:.15,action:'look',label:'看窗外',minutes:9},
  rest:{at:[735,467],face:-1.6,action:'rest',label:'歇脚',minutes:18}
}
indoor.recheck={...indoor.watch,label:'又去查了一遍门闩'}
const posts={grow:'garden',raise:'pen',pump:'well'}
function activity(key){
  if(indoor[key])return indoor[key]
  const site=sites[key]
  return {at:key==='gate'?[1129,434]:site.at,face:site.face??-.6,zone:'yard',
    action:key==='pen'?'tend':'watch',label:key==='gate'?'沿铁栏巡看':'照看'+site.label,minutes:24}
}
function choose(s,w,p,log){
  const skills=p.nature.skills,now=s.minute,plan=s.life.plan
  const post=posts[s.people[p.id].job]??(skills.tracking&&now<plan.outing?'gate':null)
  const due=(key,delay)=>log.last[key]==null||now-log.last[key]>=delay
  if(post&&due(post,95))return post
  if(skills.firearms&&p.profile.equipment?.includes('rifle')){
    if(now>=1110&&habit(s,p)==='protect'&&matters(s,w.player.person,p).resolved!=='share'&&log.last.recheck==null)return 'recheck'
    if(log.last.clean==null&&due('blocked',120))return 'clean'
    if(due('watch',210))return 'watch'
  }
  if(skills.cooking&&due('prep',180))return 'prep'
  const options=['lookout','pause','rest']
  if(s.life.fire)options.push('fire')
  const available=options.filter(key=>key!==log.history.at(-1)?.key&&
    !w.all.some(q=>q!==p&&!q.absent&&q.dailyTarget===key))
  const pool=available.length?available:options.filter(key=>key!==log.history.at(-1)?.key)
  return pool[Math.floor(roll(s,'leisure',p.id,log.sequence)*pool.length)]
}

export function spareTime(s,w,p,go){
  const plan=s.life.plan,now=s.minute
  const log=(plan.leisure??={})[p.id]??={last:{},history:[],sequence:0}
  let task=log.task
  if(task&&(task.key==='fire'&&!s.life.fire||now<task.since||now-task.since>60)){
    if(task.key==='clean'&&task.started==null)log.last.blocked=now
    task=null
  }
  if(task?.started!=null&&(p.dailyTarget!==task.key||now-task.started>=activity(task.key).minutes))task=null
  if(!task){
    task=log.task={key:choose(s,w,p,log),since:now}
    log.sequence++
  }
  const {key}=task
  const {at,face,seat,action,label,zone='hall',minutes}=activity(key)
  if(!go(w,w.people[p.id],zone,key,at,action,face,label,seat)){
    // A blocked chair must not reserve the whole afternoon.
    if(seat&&w.all.some(q=>q!==p&&q.seat===seat)){
      log.last.blocked=now
      log.task=null
    }
    return
  }
  if(task.started==null){
    task.started=now
    log.last[key]=now
    log.history.push({key,at:now})
    if(log.history.length>12)log.history.shift()
    if(zone==='yard'&&!plan.breaks[key+p.id]){
      plan.breaks[key+p.id]=true
      sceneFact(s,w,p,'去过'+sites[key].label+'。')
    }
  }
  if(now-task.started>=minutes)log.task=null
}
export function recentActivities(plan,id){
  const history=plan?.leisure?.[id]?.history
  return history?.slice(-3).map(t=>activity(t.key).label).join(' → ')??''
}
