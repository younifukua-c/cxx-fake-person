import {atPen,byre,farmService} from './estate-layout.js'
import {depth} from './country-space.js'
import {canFeed,swallow,flock,alive} from './animal-needs.js'

export const feedLimit=4
export const feedPickupPhase=.5
export const hayPortions=9
export const manger={x:-96,z:90}
export const dairyPen={x:-9,z:-16,yaw:-.69,units:106.5,length:1.04,hayX:manger.x,hayZ:manger.z}
const vertical=Math.sqrt(1-depth*depth)
function spot(x,z,height,at){
  const [u,v]=atPen(x,z)
  return {at,iconAt:[u,v-height*vertical],face:farmService.pen.face}
}
export const feedSpots={
  hay:spot(manger.x,manger.z,21,farmService.pen.at),
  grain:spot(82,91,5,atPen(82,215)),
  eggs:spot(-207,166,74,atPen(-207,222))
}
export function feedAt(x,y){
  for(const [kind,rx,ry] of [['eggs',46,27],['hay',54,30],['grain',103,33]]){
    const [u,v]=feedSpots[kind].iconAt
    if((Math.abs(x-u)/rx)**2+(Math.abs(y-v+(x-u)*depth*Math.tan(byre.yaw))/ry)**2<=1)return kind
  }
  return null
}

export {flock} from './animal-needs.js'
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const between=(x,a,b)=>a+(b-a)*x
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
const contact=.54
const walkBack=b=>b.start+b.count*b.pace+.36
const grainEnd=Math.max(...flock.map(b=>walkBack(b)+b.start+.48))
const hayFirst=1.86,hayPace=1.12
const bites=age=>Math.min(hayPortions,Math.max(0,1+Math.floor((age-hayFirst)/hayPace)))
const hayLast=hayFirst+(hayPortions-1)*hayPace,hayEnd=hayLast+1.56

// Tips at full neck flexion were measured from the loaded hen and duck.
// Scatter and aiming share a single trajectory, including the foot shuffle.
function aim(b,i){
  const angle=i*2.39996+b.yaw
  const radius=Math.sqrt((i+.4)/b.count)
  return {x:b.dx+radius*7*Math.sin(angle+b.face),z:b.dz+radius*7*Math.cos(angle+b.face),
    yaw:b.face+.54*radius*Math.sin(angle)}
}
export const kernels=flock.flatMap((b,bird)=>Array.from({length:b.count},(_,i)=>{
  const {x,z,yaw}=aim(b,i)
  const reach=b.h*(b.duck?.633:.608)
  return {x:x+Math.sin(yaw)*reach,z:z+Math.cos(yaw)*reach,
    time:b.start+(i+contact)*b.pace,bird}
})).sort((a,b)=>b.time-a.time)

// Keep the original peck order. A smaller flock scatters over fewer arcs.
const patterns=new Map([[0,kernels]])
export function scattered(life){
  const mask=life?.livestock?.skipBirds??0
  if(!Number.isInteger(mask)||mask<1||mask>=1<<flock.length)return kernels
  if(!patterns.has(mask))patterns.set(mask,kernels.filter(k=>!(mask&(1<<k.bird))))
  return patterns.get(mask)
}

export function poultryPose(b,age){
  const {x,z,yaw}=b
  if(age==null||age<=0||age>=walkBack(b)+b.start+.48)return {x,z,yaw,neck:0,walk:0,step:0}
  const distance=Math.hypot(b.dx-x,b.dz-z)
  if(age<b.start||age>=walkBack(b)){
    const back=age>=walkBack(b)
    const time=back?age-walkBack(b):age
    const d=smooth((time-.25)/(b.start-.52))
    const from=back?aim(b,b.count-1):b,to=back?b:aim(b,0)
    const bearing=Math.atan2(to.x-from.x,to.z-from.z)
    const walk=smooth((time-.12)/.4)*smooth((b.start-time)/.44)
    return {x:between(d,from.x,to.x),z:between(d,from.z,to.z),
      yaw:turn(turn(from.yaw,bearing,smooth(time/.35)),to.yaw,smooth((time-b.start+.35)/.35)),
      neck:0,walk,step:d*distance*2*Math.PI/(b.h*.52)}
  }
  const t=(age-b.start)/b.pace,i=Math.min(Math.floor(t),b.count-1)
  const a=aim(b,i),prev=aim(b,Math.max(0,i-1)),phase=t-i
  const shift=smooth(phase/.34)
  const neck=smooth((phase-.1)/(contact-.1))*smooth((.96-phase)/(.96-contact))
  return {x:between(shift,prev.x,a.x),z:between(shift,prev.z,a.z),
    yaw:turn(prev.yaw,a.yaw,shift),walk:.29*Math.sin(shift*Math.PI),step:shift*Math.PI*2,neck}
}

export function cattlePose(age){
  if(age==null)return 0
  const bite=(age-hayFirst)*Math.PI/hayPace
  return smooth(age/(hayFirst-.24))*smooth((hayEnd-age)/(hayEnd-hayLast-.22))*(1-.12*Math.sin(bite)**2)
}

const valid=kind=>kind==='grain'||kind==='hay'
// Legacy saves have only the total. Split it once, without writing during a read.
function upstairs(state){
  const n=state.loftHay
  return Number.isInteger(n)?Math.min(state.stock.hay,Math.max(0,n)):Math.floor(state.stock.hay/2)
}
function availableStock(life,held,kind){
  let count=feedLimit-Number(held===kind)
  for(const item of Object.values(life.placed??{}))if(item.kind==='feed'&&item.id===kind)count--
  return Math.max(0,count)
}
function stores(life,day){
  const old=life.livestock
  if(old?.day===day&&old?.stock)return old
  const held=old?.held??null
  return {day,held,hayTime:old?.hayTime??null,grainTime:old?.grainTime??null,skipBirds:old?.skipBirds??0,
    stock:{hay:availableStock(life,held,'hay'),grain:availableStock(life,held,'grain')}}
}
export function feedStatus(life,day){
  const state=stores(life,day)
  const {stock,held,hayTime,grainTime}=state
  const loftHay=upstairs(state)
  let grain=0
  if(grainTime!=null){
    const pattern=scattered(life)
    while(grain<pattern.length&&pattern[grain].time>grainTime)grain++
  }
  const eaten=bites(hayTime)
  return {stock:{...stock},loftHay,floorHay:stock.hay-loftHay,held,hayTime,grainTime,grain,
    hay:hayTime==null?0:Math.max(0,hayPortions-eaten)}
}

// Move the prop to the hands during a pickup. Only completion commits stock.
export function barnSupply(life,day,actor){
  const state=stores(life,day)
  const action=actor?.active
  const lifting=action?.started&&actor.phase>action.duration*feedPickupPhase
  const straw=lifting&&action.chore==='straw'
  const loft=upstairs(state)
  return {
    hay:Math.max(0,state.stock.hay-loft-(straw&&!actor.onLoft?1:0)),
    loftHay:Math.max(0,loft-(straw&&actor.onLoft?1:0)),
    grain:Math.max(0,state.stock.grain-(lifting&&action.chore==='grain'?1:0))
  }
}
export function takeFeed(life,day,kind,onLoft=false){
  const state=stores(life,day)
  if(!valid(kind)||state.held||state.stock[kind]<=0)return false
  if(kind==='hay'){
    const loft=upstairs(state)
    if(!(onLoft?loft:state.stock.hay-loft))return false
    state.loftHay=loft-Number(!!onLoft)
  }
  state.stock[kind]--
  state.held=kind
  life.livestock=state
  return true
}
export function setFeedStock(life,day,kind,amount){
  if(!Number.isFinite(amount))return false
  const state=stores(life,day)
  if(kind==='loftHay'){
    state.loftHay=Math.min(state.stock.hay,Math.max(0,Math.round(amount)))
    life.livestock=state
    return true
  }
  if(!valid(kind))return false
  const limit=availableStock(life,state.held,kind)
  state.stock[kind]=Math.max(0,Math.min(limit,Math.round(amount)))
  if(kind==='hay')state.loftHay=upstairs(state)
  life.livestock=state
  return true
}
export function returnFeed(life,day,onLoft=false){
  const state=stores(life,day)
  if(!valid(state.held)||state.stock[state.held]>=feedLimit)return false
  if(state.held==='hay')state.loftHay=upstairs(state)+Number(!!onLoft)
  state.stock[state.held]++
  state.held=null
  life.livestock=state
  return true
}
export function placeFeed(life,day,kind){
  const state=stores(life,day)
  if(!valid(kind)||state.held!==kind||state[kind+'Time']!=null||!canFeed(life,kind))return false
  state.held=null
  if(kind==='grain')state.skipBirds=flock.reduce((mask,b,i)=>alive(life,b.id)?mask:mask|(1<<i),0)
  state[kind+'Time']=0
  life.livestock=state
  return true
}
export function advanceFeed(life,seconds){
  const state=life.livestock
  if(!state||life.penSips||!Number.isFinite(seconds)||seconds<=0)return
  if(state.hayTime!=null){
    const before=bites(state.hayTime)
    state.hayTime+=seconds
    const count=bites(state.hayTime)-before
    if(count)swallow(life,'cow',count/hayPortions)
    if(state.hayTime>=hayEnd||!alive(life,'cow'))state.hayTime=null
  }
  if(state.grainTime!=null){
    const before=state.grainTime
    state.grainTime+=seconds
    for(const {time,bird} of scattered(life)){
      if(time<=before)break
      if(time<=state.grainTime)swallow(life,flock[bird].id,1/flock[bird].count)
    }
    if(state.grainTime>=grainEnd)state.grainTime=null
  }
}
