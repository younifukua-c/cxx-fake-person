import {depth} from './country-space.js'
import {seasonalWeather} from './canopy-weather.js'
import {draw} from './random.js'
import {treesIn} from './woodland.js'
import {treeGrowth} from './timber.js'
import {releasedBlades,sourceBounds} from './leaf-sites.js'
import {walkingHeight} from './terrain.js'
import {leafRest} from './yard-tracks.js'

const day=1440
export const leafLifetime=4*day
const clock=s=>((s.day??1)-1)*day+(s.minute??0)
const clamp=x=>Math.min(1,Math.max(0,x))
const limit=8192
const bin=x=>Math.floor(clamp(x)*limit)
const dist=(a,b,x,y)=>Math.hypot(a-x,(b-y)/depth)
function init(s){
  return s.life.litter??={start:clock(s),seed:s.seed??0,season:s.life.season??'autumn',
    intervals:[],edits:{},elapsed:0,revision:0,series:0}
}

// A crown sheds in rank order. Store the shared weather fronts, never a
// list of every tree in the valley. Detached leaves keep their release
// weather, even if the wind reverses while the player is elsewhere.
function record(state,sky,now,at,bonus){
  const {cycle,yellow,loss,dx,dz,wind}=sky
  const n=bin(loss),prev=state.rank
  if(prev!=null&&cycle===state.cycle&&now>=state.clock){
    if(n>prev){
      const epoch=Math.floor(Math.fround(cycle)*65536)
      state.intervals.push([prev,n,now,epoch,Math.round(yellow*1000),Math.round(dx*wind*1000),
        Math.round(dz*wind*1000),Math.floor(at*1000),state.series,bonus])
      state.revision++
    }else if(n<prev)state.series++
  }else state.series++
  state.cycle=cycle
  state.rank=n
  state.clock=now
}

// Sleep skips many wind fronts. Recover their historical bearing and
// release minute, retaining only the four days still visible on the ground.
function catchUp(s,state,now){
  const past={seed:s.seed,life:s.life},sky={}
  for(let i=Math.max(Math.floor(state.clock)+1,Math.floor(now-leafLifetime));i<now;i++){
    const dayIndex=Math.floor(i/day)
    past.day=dayIndex+1
    past.minute=i-dayIndex*day
    const offset=s.day-past.day
    past.cases=offset?s.cases?.slice(offset):s.cases
    past.weather=offset?s.cases?.[offset-1]?.weather:s.weather
    record(state,seasonalWeather(past,sky),i,state.elapsed-8,state.bonus??0)
  }
}

export function settleLeaves(s,dt=0,sky){
  const now=clock(s),state=init(s)
  const prior=state.clock??now,skip=now-prior>1
  state.elapsed+=skip?Math.max(8,now-prior):Math.max(0,dt)
  if(skip&&!sky)catchUp(s,state,now)
  state.bonus=Math.round((s.life.canopyMoisture?.bonus??0)*1e6)
  record(state,sky??seasonalWeather(s,{}),now,skip?state.elapsed-8:state.elapsed,state.bonus)
  const cutoff=now-leafLifetime
  if(Math.floor(now)!==Math.floor(prior)){
    let n=0
    while(n<state.intervals.length&&state.intervals[n][2]<=cutoff)n++
    if(n){
      state.intervals.splice(0,n)
      state.revision++
    }
    for(const id in state.edits)if(state.edits[id].born<=cutoff)delete state.edits[id]
  }
  return state
}

export function leafAge(item,now){
  return clamp((now-item.born)/leafLifetime)
}

// An old save starts with the same scattering of dry orchard leaves as
// a new one. They now have an age and a pickable identity of their own.
function opening(tree,state,visit){
  const orchard=!!tree.species
  const count=orchard?32:12
  for(let i=0;i<count;i++){
    const id='duff/'+tree.id+'/'+i
    const roll=k=>draw(state.seed,id,k)
    const born=state.start-leafLifetime*(.05+.88*roll(0))
    const turn=roll(1)*Math.PI*2
    const r=orchard?29+roll(2)*(tree.spread-30):tree.radius+14+roll(2)*tree.height*.29
    visit({id,born,x:tree.x+r*Math.cos(turn),y:tree.y+r*depth*Math.sin(turn),
      size:10+roll(3)*10,angle:roll(4)*Math.PI*2,tone:.68+.31*roll(5),species:tree.species??tree.kind})
  }
}

export function groundLeaves(life,x,y,radius,now,airborne=false){
  const state=life?.litter
  if(!state||!Number.isFinite(radius))return []
  const list=[]
  function append(item){
    if(now-item.born>=leafLifetime||item.born>now||dist(item.x,item.y,x,y)>radius)return
    if(!airborne&&item.flight&&state.elapsed-item.flight.at<item.flight.duration)return
    const age=leafAge(item,now)
    const blade={...item,zone:'yard',kind:'leaf',age}
    // Flight and sweep rendering samples its own interpolated position.
    if(!airborne)blade.height=leafRest(item.x,item.y,walkingHeight(item.x,item.y),item.angle,age)
    list.push(blade)
  }
  const visit=item=>{if(!Object.hasOwn(state.edits,item.id))append(item)}
  for(const tree of treesIn(...sourceBounds(x,y,radius,state.intervals))){
    if(tree.kind==='pine'||tree.kind==='cedar')continue
    if(state.season==='autumn'&&state.start+leafLifetime>now&&
      (life.timber?.planted?.[tree.id]?.at>state.start||treeGrowth(life,Math.floor(state.start/day)+1,tree)))
      opening(tree,state,visit)
    if(state.intervals.length)releasedBlades(tree,life,state,visit)
  }
  for(const item of Object.values(state.edits))if(!item.removed)append(item)
  return list
}

export function leavesNear(s,x,y,radius){
  return groundLeaves(s.life,x,y,radius,clock(s))
}

function write(s,item,x,y,removed){
  if(!item?.id||!Number.isFinite(item.born)||![x,y].every(Number.isFinite))return false
  const state=init(s)
  const {id,born,angle,size,tone,species}=item
  state.edits[id]=removed?{born,removed:true}:{id,born,angle,size,tone,species,x,y}
  state.revision++
  return true
}
function current(s,item){
  if(!item||clock(s)-item.born>=leafLifetime)return
  const stored=s.life?.litter?.edits[item.id]
  if(stored)return !stored.removed&&stored
  return leavesNear(s,item.x,item.y,1).find(v=>v.id===item.id)
}
export function takeLeaf(s,item){
  const found=current(s,item)
  return !!found&&write(s,found,found.x,found.y,true)
}
export function moveLeaf(s,item,x,y){
  const found=current(s,item)
  return !!found&&write(s,found,x,y,false)
}
export function placeLeaf(s,item,x,y){
  if(!item?.id)return false
  const prev=s.life.litter?.edits[item.id]
  if(prev&&!prev.removed)return false
  // Dry material in a pocket needn't dissolve when finally put down.
  const born=clock(s)-item.born>=leafLifetime?clock(s)-leafLifetime+day*.25:item.born
  return write(s,{...item,born},x,y,false)
}
