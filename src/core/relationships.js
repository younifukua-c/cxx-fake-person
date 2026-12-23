import {clamp} from './provisions.js'
import {profiles} from './catalog.js'

// Closeness is shared. Trust and grievances have a direction, even between
// close relatives. Reading a panel must not create a bond or a save entry.
const pair=(a,b)=>[a.id,b.id].sort().join('/')
const ties=(s,p)=>p.nature?.ties??profiles[s.people[p.id].profile]?.life?.ties??{}
const related=(s,a,b)=>!!(ties(s,a)[b.id]||ties(s,b)[a.id])
const known=(s,a,b)=>s.life.bonds?.[pair(a,b)]
export function affinity(s,a,b){
  return known(s,a,b)?.value??(related(s,a,b)?60:15)
}
export function bondFor(s,a,b){
  const bonds=s.life.bonds??={}
  return bonds[pair(a,b)]??={value:affinity(s,a,b),recent:[],day:0,count:0}
}
export function opinion(s,a,b){
  return known(s,a,b)?.views?.[a.id]??{
    trust:clamp((related(s,a,b)?78:38)-Math.round((a.nature.caution-50)*.25)),resentment:0
  }
}
export function disposition(s,p,other){
  const {mood,strain}=s.people[p.id]
  const {trust,resentment}=opinion(s,p,other)
  return Math.round((mood-55)*.45-(strain-10)*.35+(trust-50)*.25-resentment*.9)
}

const maxRecords=80
export function recordChange(s,p,reason,changes,other){
  if(!changes.length)return
  const log=s.life.changes??=[]
  const serial=s.life.serial=(s.life.serial||0)+1
  log.unshift({serial,day:s.day,minute:Math.floor(s.minute),who:p.id,other:other?.id,reason,changes})
  if(log.length>maxRecords)log.length=maxRecords
}

// Record actual changes after saturation, never the requested amount.
// For a single event, apply shared closeness on only one side of the pair.
export function adjust(s,p,reason,offsets,other){
  if(!s?.life||p===other)return
  const stats=s.people[p.id],changes=[]
  for(const [key,by] of Object.entries(offsets)){
    if(!by||!Number.isFinite(by))continue
    let object=stats,field=key
    if(key==='affinity'){
      object=bondFor(s,p,other);field='value'
    }else if(key==='trust'||key==='resentment'){
      const views=bondFor(s,p,other).views??={}
      object=views[p.id]??=opinion(s,p,other)
    }else if(key!=='mood'&&key!=='strain')continue
    const from=object[field],to=clamp(from+by)
    if(from===to)continue
    object[field]=to
    changes.push({key,from,to})
  }
  recordChange(s,p,reason,changes,other)
}

export function socialEffect(s,actor,listener,reason){
  if(!s?.life)return
  const principle=listener.nature.morality
  const effects={
    share:{affinity:2,trust:4,resentment:-4,mood:6,strain:-5},
    press:{affinity:-2,trust:-3,resentment:7,mood:-6,strain:4},
    recheck:{affinity:-1,trust:-1,resentment:3,mood:-2,strain:2},
    apology:{affinity:1,trust:1,resentment:-3,mood:2,strain:-2},
    scare:{mood:-2,strain:7,resentment:2},
    again:{mood:-6,strain:4,trust:-3,resentment:8,affinity:-1},
    help:{mood:5,strain:-4,trust:2,resentment:-3,affinity:1},
    passed:{trust:5,strain:-6,mood:3},
    different:{trust:-7,strain:10,resentment:Math.round(2+principle/20)},
    repeat:{mood:-1,resentment:2},
  }
  if(!Object.hasOwn(effects,reason))return
  adjust(s,listener,reason,effects[reason],actor)
  if(['press','again'].includes(reason)&&actor.nature.morality>=65)
    adjust(s,actor,'regret',{mood:-2,strain:2},listener)
  if(['share','help','apology'].includes(reason))
    adjust(s,actor,'relief',{mood:actor.nature.morality>=65?3:1,strain:-2},listener)
}

// One award per unordered pair. Meal attendance and region completion
// are the existing once-only records; rendering never grants a reward.
const sharedPoints={dine:1,hunt:4,chop:3,search:2}
export function recentActivities(s,a,b){
  const last=known(s,a,b)?.shared??{}
  return Object.keys(sharedPoints).filter(key=>last[key]===s.day)
}
export function shareActivity(s,reason,first,second){
  if(!s.life||first===second||!Object.hasOwn(sharedPoints,reason))return
  const a={id:first},b={id:second}
  const bond=bondFor(s,a,b)
  const shared=bond.shared??={}
  shared[reason]=s.day
  const from=affinity(s,a,b)
  adjust(s,a,reason,{affinity:sharedPoints[reason]},b)
  const to=affinity(s,a,b)
  if(to!==from)return {first,second,from,to}
}

export function restOvernight(s,p){
  if(!s.people[p.id].home||!s.people[p.id].alive)return
  const {mood,strain,full,water,energy}=s.people[p.id]
  const hungry=Math.min(full,water,energy)<25
  adjust(s,p,hungry?'hungry':'rest',{
    mood:Math.round(((hungry?32:60)-mood)*.4),strain:hungry?4:-Math.round(strain*.45)
  })
}
