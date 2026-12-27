import {depth} from './country-space.js'
import {walkingHeight} from './terrain.js'
import {trackWear} from './yard-tracks.js'
import {draw} from './random.js'
import {plantById,visitPlants} from './plant-index.js'
import {handsBusy} from './drinking.js'
import {flowerState,setFlowerState,flowerTip} from './wildflowers.js'

const reach=104
const runoffSpan=24
const vertical=Math.sqrt(1-depth*depth)
const sessions=new WeakMap()
const field=life=>life.trampled??={marks:{},revision:0}
function removed(life,id){
  const m=life.trampled?.marks[id]
  return m?.pulled||m?.wash>=1
}
const available=(life,item)=>!removed(life,item.id)&&
  (item.kind!=='flower'||flowerState(life,item.id)!=='picked')

function position(item,m){
  if(!item||!m?.wash)return item
  const {dx,dz,drop}=m.runoff,f=m.wash
  return {...item,x:item.x+dx*f,y:item.y+(dz*depth+drop*vertical)*f,
    height:item.height*(1-f*f),radius:item.radius*(1-.63*f*f)}
}

export function nearbyPlants(s,x,y,radius=110){
  if(!s?.life||![x,y,radius].every(Number.isFinite)||radius<=0||Math.max(Math.abs(x),Math.abs(y))>1e6)return []
  const points=[]
  const limit=Math.min(radius,500)
  visitPlants(x,y,limit+(s.life.trampled?runoffSpan:0),(root,d)=>{
    if(!available(s.life,root))return
    const item=position(root,s.life.trampled?.marks[root.id])
    if(item!==root)d=(item.x-x)**2+((item.y-y)/depth)**2
    if(d<=limit*limit)points.push({item,d})
  })
  points.sort((a,b)=>a.d-b.d)
  return points.slice(0,48).map(({item})=>{
    const m=s.life.trampled?.marks[item.id]
    if(item.kind==='flower'){
      const tip=flowerTip(s.life,item)
      return {...item,height:tip.height,dead:!!m?.dead,tip}
    }
    const flex=Math.min(1,Math.max(m?.bend??0,m?.wear??0))
    return {...item,height:item.height*(1-.8*flex),dead:!!m?.dead}
  })
}

// Complete once, after the reach animation releases the actor. Revalidate
// both the original root and the hand, since either can change en route.
export function pullPlant(s,p,id){
  if(!s?.life||s.ending||!p||p.active||p.private||p.absent||p.zone!=='yard'||p.walking||
    p.seat||p.onLoft||s.people?.[p.id]?.alive===false||handsBusy(p))return false
  const {life}=s,item=position(plantById(id),life.trampled?.marks[id])
  if(!item||!available(life,item)||!(Math.hypot(p.x-item.x,(p.y-item.y)/depth)<=reach))return false
  const group=field(life)
  const dead=group.marks[id]?.dead
  if(item.kind==='flower'){
    if(!dead&&flowerState(life,id)==='fresh'){
      life.cutFlowers??={}
      life.cutFlowers[item.bloom]=(life.cutFlowers[item.bloom]??0)+1
    }
    setFlowerState(life,s.day,id,'picked')
  }else if(!dead)life.cutGrass=(life.cutGrass??0)+1
  group.marks[id]={pulled:true,until:s.day+(item.kind==='flower'?2:5)}
  group.revision++
  return true
}

function runtime(s){
  let state=sessions.get(s.life)
  if(!state||state.field!==s.life.trampled){
    state={field:s.life.trampled,feet:new WeakMap(),held:new Set(),day:s.day,restoring:true}
    sessions.set(s.life,state)
  }
  return state
}

// The two sole contacts come from the simulated gait, even when the person
// is off camera. A planted boot holds pressure without inflicting more blows.
function sole(s,state,leg,scale,weight){
  const {x,y,yaw=0}=leg
  let boot=state.feet.get(leg)
  if(leg.lift*scale>3.5){
    if(boot)boot.raised=true
    return
  }
  if(!Number.isFinite(x+y))return
  if(!boot||boot.raised||Math.hypot(x-boot.x,(y-boot.y)/depth)>14){
    boot={x,y,roots:[]}
    state.feet.set(leg,boot)
    const dx=Math.cos(yaw),dz=Math.sin(yaw)
    visitPlants(x,y,45,(plant,d,u,v)=>{
      const r=Math.min(17,plant.radius*.69)
      const a=(u*dx+v*dz-4)/(18+r),b=(u*dz-v*dx)/(9+r)
      const contact=1-a*a-b*b
      if(contact<=0||!available(s.life,plant))return
      const group=state.field=field(s.life),id=plant.id
      const m=group.marks[id]??={bend:0,wear:0,load:0}
      if(plant.kind==='flower')m.release=0
      boot.roots.push(id)
      if(m.dead)return
      // A boot already on the ground in a save is not another step.
      if(state.restoring&&m.held)return
      const force=Math.sqrt(contact)
      // A stalk under the tread lies almost flat even for a glancing
      // step. The impact energy (and resulting damage) still uses force.
      const angle=plant.kind==='flower'?force*(2-force):force
      if(m.bend<=angle){
        m.dx=dx*.79+u/58
        m.dz=dz*.79+v/58
        m.bend=angle
      }
      // The shock is stored before it reaches the leaf tissue. Neither
      // arrival nor standing still changes colour instantly.
      m.load=Math.min(1.1-m.wear,m.load+force*weight)
      group.revision++
    })
  }
  for(const id of boot.roots)state.held.add(id)
}

// The local grade carries straw downhill. On level land the shallow hollows
// used by the puddle shader guide it instead. Sample once per loose clump.
function runoff(id,day){
  const rank=draw(0,'loose-straw',id,day)
  if(rank>.24)return false
  const item=plantById(id)
  if(!item||item.kind==='flower')return false
  const {x,y}=item,h=walkingHeight(x,y)
  const span=runoffSpan*(.44+.56*draw(0,'straw-distance',id))
  let best=-Infinity,flow
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4,u=span*Math.cos(angle),v=span*Math.sin(angle)
    const dh=h-walkingHeight(x+u,y+v*depth)
    const grade=dh+.28*trackWear(x+u,y/depth+v).hollow
    if(grade<=best)continue
    best=grade
    const drop=Math.max(0,dh),scale=span/(span+drop*vertical/depth)
    flow={dx:dh<0?0:u*scale,dz:dh<0?0:v*scale,drop:drop*scale}
  }
  flow.limit=rank<.08?1:.48+rank
  flow.speed=1/(16+draw(0,'straw-drag',id)*31)
  return flow
}

function recover(group,day,held,dt,flood=0){
  let changed=false
  for(const id in group.marks){
    const m=group.marks[id]
    if(m.until){
      if(day>=m.until){delete group.marks[id];changed=true}
      else if(flood&&m.dead&&!held.has(id)){
        const flow=m.runoff??=runoff(id,m.until)
        if(flow&&(m.wash??0)<flow.limit){
          m.wash=Math.min(flow.limit,(m.wash??0)+flood*flow.speed)
          changed=true
        }
      }
      continue
    }
    const before=m.bend,wear=m.wear
    m.held=held.has(id)
    if(!m.held){
      const recovery=2.8+10*m.wear
      if(m.release!=null){
        // Critically damped return, starting at rest. Integrate the ratio
        // so reloading a partially raised stem does not restart its motion.
        const t=m.release
        m.release+=dt/recovery*1.6
        m.bend*=(1+m.release)/(1+t)*Math.exp(t-m.release)
      }else m.bend*=Math.exp(-dt/recovery)
    }
    const transfer=Math.min(m.load,dt*.034)
    m.load-=transfer
    m.wear=wear+transfer
    if(m.wear>=1){
      m.dead=true
      m.until=day+6
      m.wear=1
      m.bend=0
    }else m.wear=Math.max(0,m.wear-Math.max(0,dt-transfer/.034)/480)
    if(m.bend<.003)m.bend=0
    if(!m.bend&&!m.wear&&!m.load)delete group.marks[id]
    if(before!==m.bend||wear!==m.wear)changed=true
  }
  if(changed)group.revision++
}

export function stepPlants(s,people,dt){
  if(!s?.life||!Number.isFinite(dt)||dt<=0)return
  const state=runtime(s)
  state.held.clear()
  if(state.field&&state.day!==s.day){
    recover(state.field,s.day,state.held,480)
    state.feet=new WeakMap()
  }
  state.day=s.day
  for(const p of people){
    if((p.zone!=='yard'&&p.zone!=='outside')||p.absent||p.private||p.seat||p.onLoft||p.bed||
      s.people?.[p.id]?.alive===false)continue
    const gait=p.gait
    if(!gait?.legs)continue
    for(const leg of gait.legs)sole(s,state,leg,gait.scale??1,p.running?.136:.094)
  }
  state.restoring=false
  if(state.field){
    const {sheetRain=0,soilWater=0}=s.life
    const flood=sheetRain>8&&soilWater>.9?Math.min(dt,sheetRain-8)*Math.min(1,(soilWater-.9)*10):0
    recover(state.field,s.day,state.held,dt,flood)
  }
}
