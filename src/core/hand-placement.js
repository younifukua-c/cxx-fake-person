import {areas} from './grounds.js'
import {walkingArea} from './room.js'
import {depth} from './country-space.js'
import {feet,walkY} from './walk-plane.js'
import {throughWall} from './room-sight.js'
import {handsBusy,heldCup} from './drinking.js'
import {holdPlant,releasePlant} from './held-plant.js'
import {holdSupply,releaseSupply} from './held-supply.js'
import {clearThrow,launch} from './hand-flight.js'
import {flightOf} from './hand-state.js'
import {placeLeaf} from './leaf-litter.js'
import {carriedItem,dropMisplaced} from './house-items.js'
import {heldCleaner} from './floor-care.js'
import {finishLeaf} from './leaf-gather.js'
import {handleGear} from './home-gear.js'
import {storeAxe} from './timber.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,(feet(a)-feet(b))/depth)
const usable=p=>!p.absent&&!p.private&&!p.bed&&!p.onLoft&&!p.active&&!p.jump&&!p.recovery&&!p.transfer&&!p.holding
const settled=p=>usable(p)&&!p.walking&&!p.rising&&!p.seat
const point=p=>[p.x,p.y]
const floor=p=>[p.x,feet(p)]

// Only a physical object can be put down. A worn coat and inventory
// quantities stay out of the hand. The belted axe comes last.
export function heldForPlacement(life,p){
  if(!life||!usable(p))return
  if(p.cupId)return {kind:'cup',id:p.cupId}
  if(p.heldSupply&&life.keptSupply?.holder===p.id&&life.keptSupply.item===p.heldSupply)
    return {kind:'supply',id:p.heldSupply.id}
  if(p.heldPlant&&life.keptPlant?.holder===p.id&&life.keptPlant.item===p.heldPlant)
    return {kind:'plant',id:p.heldPlant.id}
  if(p.heldLeaf&&life.keptLeaf?.holder===p.id)return {kind:'leaf',id:p.heldLeaf.id}
  const tool=heldCleaner(life,p)
  if(tool)return {kind:'cleaner',id:tool}
  const book=carriedItem(life,p)
  if(book)return {kind:'house',id:book}
  if(p.feedCarry&&life.livestock?.held===p.feedCarry)return {kind:'feed',id:p.feedCarry}
  if(life.pantry?.held)return {kind:'jar',id:life.pantry.held}
  for(const id of ['umbrella','flashlight','raincoat']){
    const item=life.gear?.[id]
    if(item?.held&&(id!=='raincoat'||!item.on))return {kind:'gear',id}
  }
  if(!handsBusy(p)&&life.timber?.axe&&!life.placed?.axe)return {kind:'axe',id:'axe'}
}

export function canRetrieve(life,p,item){
  const held=heldForPlacement(life,p)
  return usable(p)&&!flightOf(item)&&!handsBusy(p)&&(!held||held.kind==='axe')&&life.placed?.[item.key]===item
}

function clearContact(p,spot){
  if(p.zone!==spot.zone||!areas[p.zone]?.walkable(point(p))||!Number.isFinite(spot.x+spot.y))return false
  if(!spot.height&&!areas[p.zone].walkable(point(spot)))return false
  if(p.zone==='hall'&&throughWall(floor(p),floor(spot)))return false
  return spot.height?distance(p,spot)<=110:areas[p.zone].clear(point(p),point(spot))&&distance(p,spot)<=66
}

// Sample both sides of the line of approach. Never snap the destination
// across a wall, even if the far side has a valid navigation point.
export function placementStand(p,spot){
  if(!usable(p)||spot.zone!==p.zone||!areas[p.zone])return
  if(!spot.height&&!areas[p.zone].walkable(point(spot)))return
  const base=Math.atan2((feet(p)-feet(spot))/depth,p.x-spot.x)
  const lanes=walkingArea(areas[p.zone],p)
  const steps=spot.height?48:16
  for(const radius of spot.height?[55,74,94,106]:[54,43]){
    for(let i=0;i<steps;i++){
      const angle=base+Math.ceil(i/2)*(i%2?-1:1)*Math.PI*2/steps
      const x=spot.x+radius*Math.cos(angle)
      const y=walkY(x,feet(spot)+depth*radius*Math.sin(angle),p.zone)
      const stand={x,y,zone:p.zone}
      if(lanes.walkable([x,y])&&clearContact(stand,spot))return [x,y]
    }
  }
}

function place(s,p,expected,spot,toss){
  const {life}=s,held=heldForPlacement(life,p)
  if(s.ending||!held||held.id!==expected?.id||held.kind!==expected.kind||
    !settled(p)||s.people?.[p.id]?.alive===false||!spot||
    !(toss?clearThrow(p,held,spot):clearContact(p,spot)))return false
  const {kind,id}=held
  if(kind==='cup'){
    if(!toss||!life.drinking)return false // Ordinary placement retains the water.
    const cup=heldCup(s,p)
    if(cup?.id!==id||life.drinking.cups.some(c=>c.place==='floor'&&c.zone===p.zone&&
      Math.hypot(c.x-spot.x,c.y-feet(spot))<16))return false
    Object.assign(cup,{x:spot.x,y:feet(spot),zone:p.zone,holder:null,by:p.id,place:'floor',dirty:true,user:null,ml:0})
    for(const key of ['source','waterKind','drawnDay','drawnMinute','height','noticed'])delete cup[key]
    p.cupId=null
    return cup
  }
  if(kind==='house'||kind==='gear'){
    if(spot.height)return false
    const at=toss?point(p):point(spot)
    if(kind==='house'?!dropMisplaced(life,p,at):!handleGear(life,p,id,true,at))return false
    const item=life.houseItems?.[id]??life.gear[id]
    if(toss)Object.assign(item,{x:spot.x,y:spot.y})
    return item
  }
  if(kind==='leaf'&&p.zone==='yard'){
    if(!toss)return finishLeaf(s,p,'dropLeaf',{...p.heldLeaf,...spot})
    if(!placeLeaf(s,p.heldLeaf,spot.x,spot.y))return false
    delete life.keptLeaf
    delete p.heldLeaf
    delete p.houseCarry
    return life.litter.edits[id]
  }
  if(spot.height&&!['jar','leaf','plant','supply'].includes(kind))return false
  const placed=life.placed??={}
  let key=id
  if(kind==='feed')for(let i=1;placed[key];i++)key=id+'-'+i
  if(placed[key])return false
  const entry={...spot,kind,id,key,yaw:-p.heading}
  switch(kind){
    case 'supply':
      entry.item=releaseSupply(s,p)
      if(!entry.item)return false
      break
    case 'plant':
      entry.item=releasePlant(s,p)
      if(!entry.item)return false
      break
    case 'leaf':
      entry.item=life.keptLeaf.item
      delete life.keptLeaf
      delete p.heldLeaf
      delete p.houseCarry
      break
    case 'jar':life.pantry.held=null;break
    case 'axe':storeAxe(life,false);break
    case 'cleaner':
      life.housekeeping.tools[id]={placed:true}
      delete p.housework
      delete p.houseCarry
      break
    case 'feed':life.livestock.held=p.feedCarry=null;break
    default:return false
  }
  placed[key]=entry
  return entry
}

export function setDown(s,p,expected,spot){
  return !!place(s,p,expected,spot,false)
}

export function throwHeld(s,p,expected,spot){
  const item=place(s,p,expected,spot,true)
  if(!item)return false
  launch(s.life,p,expected,item,spot)
  return true
}

export function retrieve(s,p,item){
  const {life}=s
  if(s.ending||!settled(p)||!canRetrieve(life,p,item)||!clearContact(p,item))return false
  const {id,kind,key}=item
  switch(kind){
    case 'supply':
      if(item.item?.id!==id||!holdSupply(s,p,item.item))return false
      break
    case 'plant':
      if(!item.item||item.item.id!==id||!holdPlant(s,p,item.item))return false
      break
    case 'leaf':
      if(life.keptLeaf)return false
      life.keptLeaf={holder:p.id,item:item.item}
      p.houseCarry='leaf'
      p.heldLeaf=item.item
      break
    case 'jar':life.pantry.held=id;break
    case 'axe':storeAxe(life,true);break
    case 'cleaner':
      if(!life.housekeeping.tools[id]?.placed)return false
      life.housekeeping.tools[id]={holder:p.id}
      p.housework={tool:id}
      p.houseCarry=id
      break
    case 'feed':
      if(life.livestock.held)return false
      life.livestock.held=p.feedCarry=id
      break
    default:return false
  }
  delete life.placed[key]
  return true
}
