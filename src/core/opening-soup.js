import {clearTable,pot,serveMeal,servingPose} from './hot-dishes.js'
import {temperature} from './temperature.js'
import {minutesPerSecond} from './household-plan.js'

// The stand-alone night still has a short repeating performance. In the
// campaign keep its branching, job IDs and timings, but let the household
// own the actual dish. No second delivery on the next pass by the window.
export function kitchenRoutine(w,supper){
  const job=supper?.service??supper?.clear
  if(job?.until!=null)servingPose(w.people[job.who].person,job,supper.serviceMinutes)
  for(const h of Object.values(w.people)){
    const jobs=h.person.profile.routine
    if(!jobs?.some(j=>j.action==='serve'&&j.travel==='carry'))continue
    const window=jobs.find(j=>j.key==='window')
    h.adaptRoutine(j=>j.action==='serve'&&j.travel==='carry'?
      {...j,key:j.key??j.action,action:'look',at:window?.at??j.at,face:window?.face??j.face,travel:undefined}:j)
  }
}

// The first morning has a separate pot for the traveller.
// Do not start the next day's family alarm, give out rations or claim that
// the guest was served just because a dish was put on the kitchen table.
export function openingSoup(s,w,team,dt){
  const life=s.life
  const stirring=team.find(p=>p.task==='stir'&&!p.walking&&p.zone==='hall'&&
    Math.hypot(p.x-pot[0],p.y-pot[1])<27)
  if(stirring)life.simmer=s.minute
  if(!stirring&&!life.supper)return
  const m=life.supper??={}
  if(m.done)return
  if(!m.cook){
    if(!stirring)return
    m.stirred=(m.stirred??0)+dt
    if(m.stirred<3)return
    Object.assign(m,{name:'早饭',dish:'热汤',cook:stirring.id,finished:s.minute,ate:[],
      heat:{time:s.minute,value:temperature(s,'pot')}})
  }
  const p=team.find(person=>person.id===m.cook)
  if(!p||p.private||p.housework||p.reaction||p.tidying||p.daily||p.holding||p.transfer)return
  // Use the regular serving pace even during a nap or at 23:59.
  m.serviceMinutes=(m.serviceMinutes??0)+dt*minutesPerSecond
  const h=w.people[p.id]
  if(m.ready==null||m.service){
    const wasServing=!!m.service
    serveMeal(s,w,m,p,m.serviceMinutes)
    if(wasServing&&!m.service)h.resume()
  }else if(m.clear||s.minute>=m.ready+52||m.ate.length&&w.player.person.task!=='eat'&&w.player.person.active?.task!=='eat'){
    if(!clearTable(s,w,m,p,m.serviceMinutes))return
    if(m.cleaned==null){
      m.cleaned=s.minute
      p.reserved=true
      p.dailyLabel='收拾碗筷'
    }
    p.task='dishes'
    m.washing=(m.washing??0)+dt
    if(m.washing<5)return
    m.done=true
    p.reserved=false
    p.dailyLabel=''
    h.resume()
  }
}
