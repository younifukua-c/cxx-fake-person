import {draw} from './random.js'
import {sites} from './grounds.js'
import {sound,remember,sceneFact} from './recollections.js'

const waitingSpots=[[311,535],[385,498],[452,551],[527,495]]
const close=(p,[x,y],r=8)=>Math.hypot(p.x-x,p.y-y)<r
const duration=(s,minutes)=>s.day===1?minutes/30:minutes
const facilities=['indoor','using']
export const washing=(plan,id)=>facilities.map(k=>plan[k]).find(a=>a?.id===id)
export const queued=(plan,id)=>plan.queue.includes(id)||plan.indoorQueue?.includes(id)

export function requestWash(s,id,inside=false,mode='toilet'){
  const plan=s.life?.plan,p=s.people[id]
  if(!plan||!p?.alive||!p.home||p.recovery||queued(plan,id)||washing(plan,id)||!['toilet','wash'].includes(mode))return false
  const line=inside?(plan.indoorQueue??=[]):plan.queue
  line.push(id)
  ;(plan.purpose??={})[id]=mode
  return true
}
export function leaveQueue(plan,id){
  if(!queued(plan,id))return false
  for(const list of [plan.queue,plan.indoorQueue]){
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
  const plan=s.life.plan,active=plan[key],inside=key==='indoor'
  plan[key]=null
  p.private=false
  p.dailyLabel=''
  if(p.absent)return
  if(!plan.washed.includes(p.id))plan.washed.push(p.id)
  const place=inside?'卫生间':'外厕'
  const site=inside?sites.indoor:sites.shed
  if(active.mode!=='wash'){
    sound(s,w,'flush',{x:site.at[0],y:site.at[1],zone:inside?'hall':'yard'},place+'传来冲水声',p.id)
    if(!inside&&active.long)plan.airUntil=s.minute+duration(s,9)
  }
  const record=(plan.hygiene??={})[p.id]??={}
  record.wash=s.minute
  if(active.mode!=='wash')record.toilet=s.minute
  plan.hygiene[p.id]=record
  sceneFact(s,w,p,'洗过手，从'+place+'出来了。')
  if(p===w.player.person){
    p.task='idle'
    if(!inside&&plan.queue.length)w.player.go([296,597])
  }
}
export function washroom(s,w,team,go,dt){
  const plan=s.life.plan,now=s.minute
  for(const key of facilities){
    const inside=key==='indoor'
    const active=plan[key]
    if(active){
      const p=w.people[active.id].person
      if(now>=1439)active.until-=dt*(s.day===1?1/18:1.5)
      if(now>=active.until||p.absent)finish(s,w,key,p)
    }
    const line=inside?plan.indoorQueue:plan.queue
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
      const wait=!!plan[key]||index>0||!inside&&plan.airUntil>now
      const point=wait?(inside?[1090,523]:waitingSpots[index]):at
      if(player){
        if(p.zone!==zone){leaveQueue(plan,id);break}
        if(!p.walking&&!close(p,point))h.go(point)
        if(wait||p.walking||p.rising||!close(p,point))continue
      }else if(!go(w,h,zone,'wash-'+(wait?index:'inside'),point,'wash',2.8,wait?'在外厕排队':'洗漱')||wait)continue
      const mode=plan.purpose?.[id]||'toilet'
      leaveQueue(plan,id)
      const long=mode==='toilet'&&draw(s.seed,'house-life',s.day,id,'bath',plan.washed.length)<.46
      const span=duration(s,mode==='wash'?4:long?14:8)
      plan[key]={id,mode,started:now,until:now+span,long}
      p.private=true
      p.dailyLabel=mode==='wash'?'正在洗手':'正在如厕'
      break
    }
  }
}
