import {members,jobs,rooms,condition,morningMinute,jobIssue} from './provisions.js'
import {nightSchedule,roomAt} from './night-schedule.js'
import {draw} from './random.js'
import {volume} from './senses.js'
import {profiles} from './catalog.js'

const tread=(s,id)=>profiles[s.people[id].profile].appearance.tread||'unknown'
const placesOpen=s=>Object.keys(rooms).filter(k=>!['shed','garden','well','coop'].includes(k)||s.land.includes(k))
export function inspectSite(c){
  if(!c||c.outcome==='quiet'||c.examined)return false
  c.examined=true
  return true
}
export function compareBoots(s,c,id){
  const testimony=c?.accounts[id]
  if(!c?.examined||!testimony?.asked||testimony.tread||!members(s).includes(id))return false
  testimony.tread=tread(s,id)
  return true
}

export function attackChance(humans,mimics,day){
  if(!humans||!mimics)return 0
  if(humans>mimics)return .9
  if(humans===1&&mimics>1)return .98
  return Math.min(.87,.64+.03*day)
}

function allege(s,c,crew,actual,roll){
  const available=placesOpen(s)
  for(const id of crew){
    const p=s.people[id]
    if(id==='zhou'||!p.alive)continue
    const here=actual[id],seen=crew.filter(k=>k!==id&&actual[k]===here)
    const liar=p.traits.length&&(id===c.source||roll('deny'+id)<.65)
    const clever=liar&&roll('lie'+id)<Math.min(.95,s.day*.145)
    const safe=available.filter(k=>k!==c.place&&!crew.some(x=>x!==id&&actual[x]===k))
    const own=jobs[p.job].place
    const falsePlace=clever?(safe.includes(own)?own:safe[0]):available[Math.floor(roll('excuse'+id)*available.length)]
    const claim=liar?(falsePlace||own):here
    const sound=c.noise&&volume(Math.abs(rooms[here][1]-rooms[c.place][1]),c.noise,p.hearing)>.16
    c.accounts[id]={
      place:claim,seen:liar?[]:seen,
      sound:liar?(clever&&sound?c.noise:''):sound?c.noise:'',
      repeat:liar&&!clever&&roll('repeat'+id)<.84?(claim==='hall'?'store':'hall'):claim,
      asked:0
    }
  }
}

// Keep the private sequence apart from what the player heard or was told.
export function incident(s,order){
  const roll=k=>draw(s.seed,'after-dark',s.day,k)
  const crew=members(s).filter(id=>s.people[id].job!=='isolate')
  const sorted=list=>[...list].sort((a,b)=>roll('rank'+a)-roll('rank'+b))
  const mimics=sorted(crew.filter(id=>s.people[id].traits.length))
  const humans=sorted(crew.filter(id=>!s.people[id].traits.length))
  const actual=Object.fromEntries(crew.map(id=>[id,jobs[s.people[id].job].place]))
  const source=mimics[0]
  const c={day:s.day,clock:s.clock,time:60+Math.floor(roll('time')*230),source,accounts:{},outcome:'quiet',place:'hall',heard:[],noise:''}
  if(!s.people.zhou.alive)return c
  if(s.people.zhou.job==='watch'&&placesOpen(s).includes(s.watch))actual.zhou=s.watch
  if(s.life&&order)for(const id of crew){
    const missed=!!jobIssue(s,id,s.people[id].job)
    const slot=nightSchedule(s,id,morningMinute(s),order,missed)
    actual[id]=roomAt(slot,c.time,actual[id])
  }
  const guards=humans.filter(id=>s.people[id].job==='watch'&&s.people[id].energy>=18&&!s.life?.bedrooms?.sleepers?.[id])
  function noise(type){
    c.noise=type
    const d=Math.abs(rooms[actual.zhou][1]-rooms[c.place][1])
    const gain=volume(d,type,s.people.zhou.hearing)
    if(gain>.018)c.heard.push({type,gain})
  }
  if(!source||!humans.length){
    if(roll('wind')<.55)noise('steps')
    return c
  }
  const victim=humans.find(id=>id!=='zhou'&&!guards.includes(id))||humans[0]
  c.place=actual[victim]
  const ambush=mimics.length>1&&roll('surround')<.55
  const target=ambush?'zhou':victim
  c.place=actual[target]
  const present=humans.filter(k=>actual[k]===c.place)
  const hunters=mimics.filter(id=>id===source||ambush||actual[id]===c.place)
  const ratio=attackChance(present.length,hunters.length,s.day)
  const predatory=draw(s.seed,source,'predatory')<.9
  const sabotage=!predatory||roll('method')<Math.min(.48,.12+s.day*.035)||roll('attack')>=ratio
  if(sabotage){
    c.place='store';actual[source]='store'
    const choices=['water','food','wood','ammo'].filter(k=>s.stock[k]>0)
    const key=choices[Math.floor(roll('stock')*choices.length)]
    if(key){
      c.loss=key;c.amount=Math.min(guards.some(k=>actual[k]==='store')?0:guards.length?1:3,s.stock[key])
      s.stock[key]-=c.amount
    }
    c.outcome='damage'
    if(guards.length)actual[guards[0]]='store'
    noise('glass')
  }else{
    c.victim=target
    for(const k of hunters)actual[k]=c.place
    const p=s.people[target]
    const rescued=guards.find(k=>k!==target&&(actual[k]===c.place||roll('rescue'+k)<.83*condition(s.people[k])))
    const defender=[...new Set([...present,rescued])].find(k=>s.people[k]?.armed&&s.stock.ammo>0)
    const missed=roll('miss')<.33*condition(p)+.11*(present.length-1)
    noise('steps')
    if((missed||rescued||defender)&&roll('shout')<.38+.55*p.courage)noise('help')
    if(rescued)actual[rescued]=c.place
    let counter=false
    if(defender){
      s.stock.ammo--;noise('gun')
      counter=roll('counter')<.29*condition(s.people[defender])
    }else noise('crash')
    if(counter){
      s.people[source].alive=false;s.people[source].health=0;c.dead=source;c.outcome='counter'
    }else if(missed||rescued||defender&&roll('cover')<.52){
      p.health=Math.max(1,p.health-26);c.outcome='hurt'
    }else{
      p.health=0;p.alive=false;c.dead=target;c.outcome='missing'
    }
  }
  // A tread pattern is shared by several people. It is a lead, never a verdict.
  c.track=tread(s,source)
  c.traces=new Set(crew.filter(id=>actual[id]===c.place)).size
  allege(s,c,crew,actual,roll)
  return c
}
export function question(s,day,id){
  const c=s.cases.find(item=>item.day===day),a=c?.accounts[id]
  if(!a||a.asked>=3||!members(s).includes(id)||s.ending)return false
  a.asked++
  return true
}
