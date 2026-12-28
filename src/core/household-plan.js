import {draw} from './random.js'
import {earlyRoutine} from './aging.js'
import {members} from './provisions.js'

// Game minutes per second of ordinary play, after the player's speed choice.
export const minutesPerSecond=1.5

// The old opening used eighteen seconds per game minute. Convert just
// unfinished activities before the first frame, without moving the clock.
export function resumeDay(s){
  const l=s.life
  l.bodyMinute=s.minute
  if(s.day!==1)return
  if(l.checkUntil!=null){
    l.listenSeconds=Math.max(0,(l.checkUntil-s.minute)*18)
    delete l.checkUntil
  }
  const m=l.supper
  if(m&&!m.done&&m.serviceMinutes==null){
    m.serviceMinutes=0
    if(m.cleaned!=null)m.washing=Math.max(0,(s.minute-m.cleaned)*18)
    // Legacy service deadlines used 1/18 of each stage's normal minutes.
    // Rebase them at zero with the same fraction of the gesture left.
    const job=m.service??m.clear
    if(job)for(const key of ['since','until','blockedAt']){
      if(job[key]!=null)job[key]=(job[key]-s.minute)*18
    }
  }
  // Every old first-day wash lasted 1/30 of its scheduled minutes.
  for(const room of ['indoor','primary','using']){
    const active=l.plan?.[room]
    if(active&&active.until-active.started<1){
      active.started=s.minute-(s.minute-active.started)*30
      active.until=s.minute+(active.until-s.minute)*30
    }
  }
}

// Keep the family member's actual walk to the door independent of naps.
export function listenAtDoor(s,dt){
  const l=s.life
  if(!l.guard)return false
  l.listenSeconds=s.guest==='waiting'?Math.max(0,(l.listenSeconds??0)-dt):0
  return l.listenSeconds>0
}

const mealNames=['早饭','午饭','晚饭']
const recipes=[
  [{dish:'小米粥和煎蛋',moisture:1},{dish:'葱油面',moisture:.86}],
  [{dish:'土豆炖肉',moisture:.96},{dish:'野菜饺子',moisture:.78}],
  [{dish:'杂粮焖饭',moisture:.64},{dish:'萝卜炖鸡',moisture:1}]
]
export const roll=(s,...keys)=>draw(s.seed,'house-life',s.day,...keys)
export const residents=(s,world)=>members(s).map(id=>world.people[id].person).filter(p=>!p.absent)

export function dayPlan(s,world){
  const people=residents(s,world),wake={}
  // The cook shares the afternoon with a real drink trip, personal care
  // and cleaning. Skill shortens prep, never the simmer or those trips.
  const skill=Math.max(0,...people.filter(p=>p!==world.player.person).map(p=>p.nature?.skills?.cooking??0))
  for(const p of people){
    const start=353-Math.round(23*earlyRoutine(p))
    wake[p.id]=start+Math.floor(roll(s,p.id,'rise')*49)
  }
  const meals=mealNames.map((name,i)=>{
    const dish=Math.floor(roll(s,'recipe',i)*2)
    const recipe=Math.min(120,[40,67,58][i]+dish*21+Math.floor(roll(s,'cook',i)*34))
    const simmer=40
    const minutes=i===0?recipe:simmer+Math.round((recipe-simmer)/(1+skill))
    return {name,...recipes[i][dish],minutes,start:[368,655,995][i]+Math.floor(roll(s,'start',i)*16),ate:[]}
  })
  return {day:s.day,wake,meals,washed:[],queue:[],outing:420+Math.floor(roll(s,'return')*46),
    helped:[],visits:{},breaks:{},airUntil:0}
}
