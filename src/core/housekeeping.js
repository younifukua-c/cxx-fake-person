import {tidyCups} from './drinking.js'
import {level,standingPoint} from './room.js'
import {depth} from './country-space.js'
import {witness,distance} from './recollections.js'
import {retiringMinute} from './bedroom-life.js'
import {carriedItem,dropMisplaced,itemHome,misplacedItems,returnMisplaced,takeMisplaced} from './house-items.js'

import {cleaningRack} from './house-stations.js'
import {chores,alreadyClean,finishFloor,floorHeading} from './floor-care.js'
export {cleaningRack}
// Walk the shared rooms. Look across the aisle at each stop, without
// entering an occupied bedroom or looking through a closed partition.
const table=[711,309,-1.35],lounge=[763,485,2.64],passage=[843,550,-1.1]
const entry=[967,680,-.87],rug=[811,657,2.69],sideboard=[961,617,-1.28]
const rounds=[
  {start:535,tool:'broom',checks:[table,lounge,rug],work:[829,488],face:-1.34},
  {start:800,tool:'mop',checks:[sideboard,entry,rug],work:[919,654],face:.31},
  {start:1110,tool:'broom',checks:[table,lounge,passage],work:[864,621],face:2.1}
]
const atRack='放回清洁工具'
const reach=28
const close=(p,[x,y])=>p.zone==='hall'&&distance(p,{x,y})<reach
const busy=p=>p.active||p.focus||p.exchange||p.reserved||p.reaction||p.signal||p.rising||
  p.serving||p.holding||p.transfer||p.private||p.arriving||p.bed||p.recovery
const housekeepingKey='housework-'

function release(s,h){
  const p=h.person
  delete p.housework
  if(!p.dailyTarget?.startsWith(housekeepingKey)||busy(p))return
  h.stop()
  p.dailyTarget=null
  p.dailyLabel=''
  if(s.day===1){p.daily=false;h.resume()}
}

function leave(s,w,state){
  const round=state.active,h=w.people[round.who],p=h.person
  if(state.tools[round.tool]?.holder===round.who){
    state.tools[round.tool]={at:[p.x,p.y]}
  }
  if(round.item&&carriedItem(s.life,p)===round.item)dropMisplaced(s.life,p)
  release(s,h)
  delete state.active
}

function phase(r,action){
  r.action=action
  r.time=0
}

function visible(life,p){
  if(p.zone!=='hall')return
  return misplacedItems(life).find(item=>item.zone==='hall'&&distance(p,item)<340&&
    witness(p,item)&&level.clear([p.x,p.y],[item.x,item.y]))
}

// Stop short of a loose object and face it, rather than stepping on it.
function approach(r,p,item){
  r.item=item.id
  r.where=[item.x,item.y]
  const dx=p.x-item.x,dz=(p.y-item.y)/depth
  const fraction=Math.min(1,33/Math.max(1,Math.hypot(dx,dz)))
  r.stand=standingPoint([item.x+dx*fraction,item.y+dz*fraction*depth])
  r.face=Math.atan2((item.y-r.stand[1])/depth,item.x-r.stand[0])
  phase(r,'collect')
}

function patrol(s,w,state,p,go,dt){
  const r=state.active,h=w.people[p.id],route=rounds[r.slot]
  const rack=cleaningRack[r.tool],tool=state.tools[r.tool],holding=tool?.holder===p.id
  const carrying=carriedItem(s.life,p)
  if(carrying&&r.item!==carrying)return
  if(busy(p)){
    p.housework=holding?{tool:r.tool}:null
    return
  }
  const nearby=(key,point,face,label,duration)=>{
    const goal=standingPoint(point)
    const arrived=go(w,h,'hall',housekeepingKey+key,goal,'idle',face,label)
    if(!arrived||!close(p,goal)){
      if(arrived)p.dailyTarget=null
      return false
    }
    r.time+=dt
    return r.time>=duration
  }
  p.housework={tool:holding?r.tool:null,cleaning:false}
  if(r.action==='look'||r.action==='take'&&!r.time){
    const found=visible(s.life,p)
    if(found){
      approach(r,p,found)
      return
    }
  }
  if(r.action==='look'){
    const index=r.stop??0
    const [x,y,face]=route.checks[index]
    const glance=face+Math.min(1,r.time/.85)*1.4-.7
    if(nearby('look-'+r.slot+'-'+index,[x,y],glance,'看看屋里有没有东西乱放',1.05)){
      r.time=0
      if(index+1===route.checks.length)phase(r,'take')
      else r.stop=index+1
    }
  }else if(r.action==='collect'){
    const item=misplacedItems(s.life).find(i=>i.id===r.item&&i.x===r.where[0]&&i.y===r.where[1])
    if(!item){phase(r,'look');return}
    const arrived=nearby('get-'+item.id,r.stand,r.face,'捡起地上的东西',.85)
    p.housework.bend=Math.min(1,r.time/.67)
    p.housework.pickup=item
    if(arrived)phase(r,takeMisplaced(s.life,item.id,p)?'put':'look')
  }else if(r.action==='put'){
    if(!carrying||nearby('put-'+r.item,itemHome(r.item),-1.45,'把东西放回原处',.7)&&
      returnMisplaced(s.life,r.item,p)){
      delete r.item
      phase(r,'look')
    }
  }else if(r.action==='take'){
    // A person using the tool keeps it. Never duplicate the prop or steal it from their hands.
    if(!tool?.at&&alreadyClean(state,r.tool,route.work)){
      state.finished.push(r.slot)
      leave(s,w,state)
      return
    }
    if(tool?.holder||tool?.placed){release(s,h);r.time=0;return}
    const take=nearby('take-'+r.tool,tool?.at??rack.stand,tool?.at?p.heading:rack.face,
      r.tool==='mop'?'取拖把':'取扫帚',.7)
    if(r.time>0)p.housework.reach=tool?.at??rack.at
    if(take){
      state.tools[r.tool]={holder:p.id}
      p.housework.tool=r.tool
      r.heading=floorHeading(route.work,r.tool,route.face)
      phase(r,'clean')
    }
  }else if(r.action==='clean'){
    const heading=r.heading??route.face
    const done=nearby('clean-'+r.slot,route.work,heading,r.tool==='mop'?'拖地':'扫地',4.5)
    p.housework.cleaning=r.time>0&&Math.cos(heading-p.heading)>.95
    if(done&&finishFloor(s,p,r.tool))phase(r,'return')
  }else{
    const done=nearby('return-'+r.tool,rack.stand,rack.face,atRack,.7)
    if(r.time>0)p.housework.park=Math.min(1,r.time/.62)
    if(done){
      delete state.tools[r.tool]
      state.finished.push(r.slot)
      leave(s,w,state)
    }
  }
}

// The caller removes cooks, diners, bathroom queues and retiring residents
// before allocating discretionary chores. Never resume a stale trip to a tool.
export function housekeeping(s,w,free,go,sink,dt){
  const state=chores(s)
  const slot=rounds.findLastIndex(r=>s.minute>=r.start)
  const cook=free.find(p=>p!==w.player.person&&p.nature.skills.cooking)
  const route=rounds[slot],end=s.life.plan.meals[slot+1]?.start??(cook?retiringMinute(s,cook):0)
  // Finish the short return to the store before heading to bed. Never
  // defer cooking or urgent personal care, or start a new job in this time.
  const returning=state.active?.action==='return'&&state.active.who===cook?.id&&slot===rounds.length-1
  const available=route&&s.minute<end+(returning?10:0)&&cook&&cook.zone==='hall'&&(s.day>1||s.minute>=570)
  if(state.active&&(!available||state.day!==s.day||state.active.who!==cook.id||
    state.active.slot!==slot))leave(s,w,state)
  if(state.day!==s.day){state.day=s.day;state.finished=[];delete state.floor}
  return free.filter(p=>{
    const current=state.active?.who===p.id
    const carrying=current&&(state.tools[state.active.tool]?.holder===p.id||carriedItem(s.life,p))
    if(!carrying&&tidyCups(s,w,p,go,sink)){
      if(current)delete p.housework
      return false
    }
    if(!available||p!==cook||state.finished.includes(slot)||p.cupId)return true
    if(!current){
      if(s.minute>end-15||busy(p)||carriedItem(s.life,p))return true
      if(s.day===1&&['cut','stir','carry','serve'].includes(p.task))return true
      const tool=Object.keys(state.tools).find(key=>state.tools[key].at)??route.tool
      if(state.tools[tool]?.placed)return true
      state.active={slot,tool,who:p.id,action:'look',time:0}
    }
    patrol(s,w,state,p,go,dt)
    const waiting=state.active?.action==='take'&&state.tools[state.active.tool]?.holder
    return !!waiting&&waiting!==p.id
  })
}
