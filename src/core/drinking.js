import {areas,sites,samePlace} from './grounds.js'
import {facing,stops} from './room.js'
import {perception} from './senses.js'
import {clamp,waterPerPortion,spendEnergy} from './provisions.js'
import {digest} from './body-needs.js'
import {adjust} from './relationships.js'
import {witness,remember} from './recollections.js'
import {cupSource,cupSize,supplyIssue,fillCup,shelfFoot,shelfStand} from './cup-sources.js'
import {counterHeight} from './kitchen-layout.js'
import {depth} from './country-space.js'
import {feet,walkY} from './walk-plane.js'
import {throughWall} from './room-sight.js'
import {flightOf} from './hand-state.js'
import {allowPickup,drySpills,releaseDistantCups} from './cup-spill.js'

export {cupSize}
// Use the same precision as the HUD. A few simulated seconds of thirst
// must not spend another portion while the water meter still reads 100.
export const hydrated=stats=>Math.round(stats.water)>=100
export const pumpCost=2
const shelfSize=4,manualLimit=3
const near=(p,zone,[x,y],range=55)=>p.zone===zone&&Math.hypot(p.x-x,p.y-y)<range
const kitchen=p=>near(p,'hall',stops.mother)
const table=p=>near(p,'hall',stops.map)||p.seat?.startsWith('dining-')
const cupFootY=c=>c.y+(c.height||0)*Math.sqrt(1-depth*depth)
export const cupLanding=c=>({x:c.x,y:walkY(c.x,cupFootY(c),c.zone),zone:c.zone,height:c.height??0})
export function cupStand(c){
  const {x,y,zone}=cupLanding(c)
  return areas[zone].nearest([x,y])
}
export function besideCup(p,c){
  if(flightOf(c)||!samePlace(p,c))return false
  if(c.zone==='hall'&&throughWall([p.x,feet(p)],[c.x,cupFootY(c)]))return false
  if(c.height)return Math.hypot(p.x-c.x,(feet(p)-cupFootY(c))/depth)<=110
  const point=cupStand(c)
  return near(p,c.zone,point,86)&&areas[p.zone].clear([p.x,p.y],point)
}
const clean=id=>({id,place:'kitchen',zone:'hall',holder:null,ml:0,dirty:false,x:null,y:null})
const hand=(p,c)=>{
  p.cupId=c.id
  Object.assign(c,{holder:p.id,place:'hand',zone:p.zone,x:null,y:null})
  delete c.height
  delete c.fallenYaw
  delete c.pickupUntil
}

export function initDrinking(s,w){
  const state=s.life.drinking??={cups:Array.from({length:shelfSize},(_,i)=>clean('cup'+(i+1)))}
  if(state.spills?.length)drySpills(s)
  for(const p of w.all){
    const held=state.cups.find(c=>c.holder===p.id)
    p.cupId=held?.id??null
    p.tidying=held?.noticed?.id===p.id
    p.cupMotion=''
    p.cupProgress=0
  }
  return state
}
export const heldCup=(s,p)=>s.life.drinking.cups.find(c=>c.holder===p.id)
export {handsBusy} from './hand-state.js'
export function strokesLeft(s){
  const state=s.life.drinking
  return manualLimit-(state.day===s.day?state.drawn:0)
}
// An ordinary walk can be redirected. A prop transfer or a committed
// action must finish before a new water request can own the hands.
export function waterBlock(p,life){
  if(p.private||p.absent)return 'away'
  if(p.serving||p.heatGear)return 'serving'
  if(p.holding||p.transfer||p.feedCarry||p.houseCarry||p.fishing||p.heldLeaf||p.housework||
    life?.pantry?.held||life?.gear?.umbrella?.held||life?.gear?.flashlight?.held||
    life?.gear?.raincoat?.held&&!life.gear.raincoat.on)return 'hands'
  if(p.rising)return 'rising'
  if(p.active?.cupAction)return 'pouring'
  if(p.active||p.reserved)return 'busy'
  return null
}
const onRack=(cups,id)=>cups.find(c=>c.place==='kitchen'&&(!id||c.id===id))
function wellIssue(s,p){
  if(!near(p,'yard',sites.well.at))return 'near'
  if(strokesLeft(s)<=0)return 'dry'
  return s.people[p.id].energy<pumpCost?'tired':null
}
function clearLanding(s,p,spot){
  const {zone,x,y,height}=spot
  if(!samePlace(p,spot)||!Number.isFinite(x+y+(height??0)))return false
  const stand=cupStand(spot)
  if(!height&&Math.hypot(stand[0]-x,stand[1]-walkY(x,cupFootY(spot),zone))>9)return false
  return besideCup(p,spot)&&!s.life.drinking.cups.some(c=>c.place==='floor'&&samePlace(p,c)&&Math.hypot(c.x-x,c.y-y)<16)
}
export function waterIssue(s,p,action,id){
  if(!s.life?.drinking||s.ending||!s.people[p.id]?.alive||p.walking||waterBlock(p,s.life))return 'busy'
  const cup=heldCup(s,p),cups=s.life.drinking.cups
  switch(action){
    case 'pump':
      return cup?'hands':wellIssue(s,p)
    case 'take':{
      if(cup)return 'hands'
      const slot=cups.indexOf(onRack(cups,id))
      if(slot===-1)return 'gone'
      return kitchen(p)||near(p,'hall',shelfStand(slot),27)?null:'near'
    }
    case 'fill':{
      if(!cup)return 'empty'
      if(cup.ml)return 'hands'
      if(cup.dirty&&cup.user!==p.id)return 'dirty'
      const source=cupSource(id)
      if(!source||!near(p,source.zone,source.at,37))return 'near'
      return id==='well'?wellIssue(s,p):supplyIssue(s,id)
    }
    case 'pick':{
      const c=cups.find(c=>c.id===id)
      if(cup)return 'hands'
      if(!c||!['table','floor'].includes(c.place))return 'gone'
      return (c.place==='table'?table(p):besideCup(p,c))?null:'near'
    }
    case 'drink':
      if(!cup?.ml)return 'empty'
      if(cup.dirty&&cup.user!==p.id)return 'dirty'
      return hydrated(s.people[p.id])?'full':null
    case 'wash':return !cup?'empty':!kitchen(p)&&!near(p,'hall',cupSource('basin').at,37)?'near':null
    case 'table':return !cup?'empty':!table(p)?'near':cups.some(c=>c.place==='table')?'occupied':null
    case 'floor':return !cup?'empty':p.seat?'stand':id&&!clearLanding(s,p,id)?'occupied':null
    default:return 'busy'
  }
}

// One portion is debited on filling. Hydration only changes on the swallow.
// Retest the target at contact, so a cancelled walk or a competing pickup costs nothing.
export function useWater(s,p,action,id){
  const issue=waterIssue(s,p,action,id)
  if(issue)return issue
  const state=s.life.drinking,stats=s.people[p.id],cups=state.cups
  const cup=heldCup(s,p)
  if(action==='pump'||action==='fill'&&id==='well'){
    if(state.day!==s.day){state.day=s.day;state.drawn=0}
    state.drawn++
    spendEnergy(stats,pumpCost)
    if(action==='pump'){s.stock.water++;return null}
  }
  if(action==='take')hand(p,onRack(cups,id))
  else if(action==='fill')fillCup(s,cup,id)
  else if(action==='drink'){
    const portion=waterPerPortion*cup.ml/cupSize
    stats.water=clamp(stats.water+portion)
    digest(stats,'water',portion)
    cup.ml=0
    for(const key of ['source','waterKind','drawnDay','drawnMinute'])delete cup[key]
    cup.dirty=true
    cup.user=p.id
  }else if(action==='pick'){
    const c=cups.find(item=>item.id===id)
    hand(p,c)
    delete c.noticed
    delete c.by
  }else{
    if(action==='wash')cups[cups.indexOf(cup)]=clean(cup.id)
    else{
      let [x,y]=stops.map
      if(action==='floor'&&id){
        ;({x,y}=id)
        if(id.height>0)cup.height=id.height
        else{cup.dirty=true;cup.user=null;allowPickup(s,cup)}
      }else if(action==='floor'){
        const area=areas[p.zone]
        const offsets=[[47,9],[-47,9],[32,-20],[-32,-20],[0,26],[0,-26]]
        const landing=offsets.map(([dx,dy])=>[p.x+dx,p.y+dy]).find(a=>area.walkable(a)&&
          area.clear([p.x,p.y],a)&&!cups.some(c=>c.place==='floor'&&samePlace(p,c)&&Math.hypot(c.x-a[0],c.y-a[1])<24))
        if(!landing)return 'occupied'
        ;[x,y]=landing
        cup.dirty=true
        cup.user=null
      }
      Object.assign(cup,{place:action,holder:null,x,y,zone:p.zone,by:p.id})
    }
    p.cupId=null
  }
  return null
}

const moves={fill:'fill',take:'take',wash:'wash',drink:'drink',floor:'set',table:'set',pick:'take',pump:'pump'}
const seconds={pump:3.1,fill:1.65,take:1.15,wash:2.4,drink:1.85,floor:.94,table:.75,pick:.85}
export function handleWater(s,h,action,id,done){
  const p=h.person
  if(action==='take'&&!id)id=onRack(s.life.drinking.cups)?.id
  const issue=waterIssue(s,p,action,id)
  if(issue)return issue
  if(action==='take'){
    const [x,y]=shelfFoot(s.life.drinking.cups.findIndex(c=>c.id===id))
    h.face(cupLanding({x,y,height:counterHeight,zone:'hall'}))
  }
  if(action==='wash')p.target=facing.kitchen
  const source=action==='fill'?cupSource(id):null
  if(source){
    const [x,y]=source.spout??source.point
    h.face({x,y:walkY(x,y,p.zone)})
    if(source.kind==='rain')p.target-=.95
  }
  if(action==='floor'&&id)h.face(cupLanding(id))
  if(action==='pick'){
    const c=s.life.drinking.cups.find(c=>c.id===id)
    if(c.place==='table')p.target=facing.map
    else h.face(cupLanding(c))
  }
  if(action==='pump')p.target=sites.well.face
  if(action==='table')p.target=facing.map
  const task=action==='drink'?'drink':action==='wash'?'dishes':action==='pump'?'inspect':'idle'
  const started=h.perform(task,seconds[action],()=>{
    p.cupMotion='';p.cupProgress=0
    done(useWater(s,p,action,id))
  },p.seat||undefined)
  if(started===false)return 'busy'
  p.cupMotion=moves[action]
  p.active.cupMotion=p.cupMotion
  p.active.cupAction=action
  if(action!=='pump')p.active.cupTarget=p.cupId||id
  if(source)p.active.cupSource=id
  if(action==='floor'&&id)p.active.cupLanding=id
  return null
}

// The household cook notices objects in their own field of view. A cup on
// the dining table is in use. Only floor clutter needs unsolicited cleanup.
export function stepCups(s,w,residents){
  const state=s.life.drinking
  if(state.spills?.length)drySpills(s)
  releaseDistantCups(s,w)
  for(const p of w.all){
    if(p.cupMotion){
      if(p.active?.cupMotion!==p.cupMotion)p.cupMotion=''
      p.cupProgress=p.cupMotion?Math.min(1,p.phase/p.active.duration):0
    }
    if(p.cupId)heldCup(s,p).zone=p.zone
  }
  const cook=residents.find(p=>p!==w.player.person&&p.nature.skills.cooking)
  if(!cook||cook.private||cook.absent)return
  for(const c of state.cups){
    if(c.place!=='floor'||c.height||c.noticed||flightOf(c)||!witness(cook,c)||perception(cook,c,true)<.55)continue
    const before=s.people[cook.id].mood
    adjust(s,cook,'cupMess',{mood:-4})
    c.noticed={id:cook.id,loss:before-s.people[cook.id].mood}
    remember(s,cook.id,null,'地上怎么又有杯子？')
  }
}

function finishTidy(s,h){
  const p=h.person
  p.tidying=false
  p.dailyTarget=null
  p.dailyLabel=''
  if(s.day===1){p.daily=false;h.resume()}
}
export function tidyCups(s,w,p,go,sink){
  const h=w.people[p.id],cups=s.life.drinking.cups
  const carried=heldCup(s,p)
  const c=carried??cups.find(c=>c.place==='floor'&&c.noticed?.id===p.id&&c.pickupUntil==null)
  if(!c||c.noticed?.id!==p.id){
    if(p.tidying)finishTidy(s,h)
    return false
  }
  if(p.active||p.focus||p.exchange||p.serving||p.reaction||p.reserved||p.private||p.holding||p.transfer||p.signal||p.rising)return true
  p.tidying=true
  if(!carried){
    if(w.player.person.active?.cupTarget===c.id)return true
    if(!besideCup(p,c)){
      p.daily=true
      go(w,h,c.zone,'collect-'+c.id+'-'+c.x+'-'+c.y,[c.x,c.y],'idle',0,'去捡水杯')
      return true
    }
    if(p.walking)h.stop()
    p.daily=true
    p.dailyLabel='捡起水杯'
    h.face(c)
    if(h.perform('idle',.9,()=>{
      p.cupMotion='';p.cupProgress=0
      if(c.place==='floor'&&besideCup(p,c)&&!p.cupId)hand(p,c)
    })!==false){
      p.cupMotion='take'
      Object.assign(p.active,{cupMotion:'take',cupTarget:c.id,cupAction:'pick'})
    }
  }else if(go(w,h,'hall','wash-'+c.id,sink,'idle',-1.55,'把杯子送回厨房')&&near(p,'hall',sink)){
    p.dailyLabel='清洗水杯'
    if(h.perform('dishes',2.5,()=>{
      p.cupMotion='';p.cupProgress=0
      if(c.holder!==p.id||!near(p,'hall',sink))return
      const gain=Math.min(1,Math.max(0,c.noticed.loss-1))
      if(gain)adjust(s,p,'cupClean',{mood:gain})
      cups[cups.indexOf(c)]=clean(c.id)
      p.cupId=null
      finishTidy(s,h)
    })!==false){
      p.cupMotion='wash'
      Object.assign(p.active,{cupMotion:'wash',cupAction:'wash',cupTarget:c.id})
    }
  }
  return true
}
