import {draw} from './random.js'
import {handActionReady,canTakeLoose} from './hand-state.js'
import {digest} from './body-needs.js'
import {adjust} from './relationships.js'

const kinds=new Set(['grass','weed','flower','fruit'])
const mouthfuls=3

export function canHoldPlant(s,p){
  return canTakeLoose(s,p)&&!p.heldPlant&&!s.life.keptPlant
}

// Fictional game properties belong to a particular root, not to real-world
// species. Never redraw them when the same object is dropped or examined.
function harvest(s,item){
  const {id:sourceId,kind,species,bloom,height,radius,size,stage,dead}=item
  const fruit=kind==='fruit'
  const roll=draw(s.seed,'plant-texture',sourceId)
  const toxic=!fruit&&!dead&&draw(s.seed,'plant-hazard',sourceId)<.12
  const rejectAt=dead?1:fruit?(stage==='overripe'&&roll<.6?2:0):roll<.2?1:roll<.68?2:0
  const serial=s.life.plantSerial=(s.life.plantSerial??0)+1
  return {id:'plant:'+serial,sourceId,kind,species,bloom,height,radius,size,stage,dead,
    toxic,rejectAt,bites:0,portion:1}
}

function carry(p,item){
  p.houseCarry='plant'
  p.heldPlant=item
}

export function restorePlant(life,p){
  const kept=life.keptPlant
  if(!p.houseCarry&&kept?.holder===p.id&&kept.item?.portion>0&&kinds.has(kept.item.kind))carry(p,kept.item)
  else delete p.heldPlant
}

export function holdPlant(s,p,item){
  if(!canHoldPlant(s,p)||p.walking||!item?.id||!kinds.has(item.kind))return false
  const held=item.sourceId?item:harvest(s,item)
  if(!(held.portion>0))return false
  s.life.keptPlant={holder:p.id,item:held}
  carry(p,held)
  return true
}

function heldBy(s,p){
  const kept=s.life.keptPlant
  return p.houseCarry==='plant'&&kept?.holder===p.id&&kept.item===p.heldPlant&&p.heldPlant
}

export function releasePlant(s,p){
  const item=heldBy(s,p)
  if(!item)return false
  delete s.life.keptPlant
  delete p.heldPlant
  delete p.houseCarry
  return item
}

export function canBite(s,p){
  if(!handActionReady(s,p)||p.walking||p.holding||p.serving||!s.people?.[p.id])return false
  const item=heldBy(s,p)
  return !!item&&item.portion>0&&!item.rejected
}

function nourish(stats,key,amount){
  const gain=Math.min(100-stats[key],amount)
  if(gain>0){
    stats[key]+=gain
    digest(stats,key==='full'?'food':key,gain)
  }
}

// A click commits one bite after hand contact. The next bite is always a
// separate choice. Spat-out fibres cannot feed the player or be retried.
export function bitePlant(s,p,expectedId,expectedBites){
  if(!canBite(s,p))return false
  const item=p.heldPlant,stats=s.people[p.id]
  if(item.id!==expectedId||expectedBites!=null&&expectedBites!==item.bites)return false
  const fruit=item.kind==='fruit'
  item.bites++
  item.portion=(mouthfuls-item.bites)/mouthfuls
  let outcome='swallowed'
  if(item.toxic){
    outcome='poisoned'
    stats.health=Math.max(1,stats.health-12)
    adjust(s,p,'plantPoison',{mood:-22,strain:32})
  }else if(item.bites===item.rejectAt){
    outcome='rejected'
    item.rejected=true
    adjust(s,p,'plantReject',{mood:-12,strain:15})
  }else{
    nourish(stats,'full',fruit?4:1)
    if(fruit)nourish(stats,'water',2)
    if(fruit&&item.stage==='ripe')adjust(s,p,'fruitTaste',{mood:1,strain:-1})
    else adjust(s,p,'plantTaste',{mood:-2,strain:2})
  }
  if(!item.portion)releasePlant(s,p)
  return {outcome,portion:item.portion}
}
