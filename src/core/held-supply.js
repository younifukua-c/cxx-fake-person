import {handActionReady,canTakeLoose} from './hand-state.js'
import {depth} from './country-space.js'
import {barnStops} from './barn-space.js'
import {kitchenLayout} from './kitchen-layout.js'
import {hearthMarks} from './hearth.js'
import {change} from './provisions.js'

const portions={eggs:{food:1},wood:{wood:1}}
export const supplyStops={
  fridge:{kind:'eggs',zone:'hall',at:kitchenLayout.fridge},
  stove:{kind:'wood',zone:'hall',at:hearthMarks.stove.at,face:hearthMarks.stove.face},
  stores:{kind:'wood',zone:'yard',at:barnStops.stores.at,face:barnStops.stores.face}
}
const valid=item=>item&&!item.stored&&Object.hasOwn(portions,item.kind)
const standing=p=>!p.walking&&!p.seat&&!p.onLoft

function carry(p,item){
  p.houseCarry='supply'
  p.heldSupply=item
}

export function restoreSupply(life,p){
  const kept=life.keptSupply
  if(!p.houseCarry&&kept?.holder===p.id&&kept.item?.id&&valid(kept.item))carry(p,kept.item)
  else delete p.heldSupply
}

export function canHoldSupply(s,p){
  return canTakeLoose(s,p)&&standing(p)&&!p.heldSupply&&!s.life.keptSupply
}

// A new bundle gets a stable identity only once. Retrieval keeps that identity.
export function holdSupply(s,p,item){
  if(!canHoldSupply(s,p)||!valid(item))return false
  if(!item.id){
    const serial=s.life.supplySerial=(s.life.supplySerial??0)+1
    item={id:'supply:'+serial,kind:item.kind}
  }
  s.life.keptSupply={holder:p.id,item}
  carry(p,item)
  return true
}

function heldBy(s,p){
  const kept=s?.life?.keptSupply
  return p?.houseCarry==='supply'&&kept?.holder===p.id&&kept.item===p.heldSupply&&p.heldSupply
}

export function releaseSupply(s,p){
  const item=heldBy(s,p)
  if(!item)return false
  delete s.life.keptSupply
  delete p.heldSupply
  delete p.houseCarry
  return item
}

export function supplyStatus(s,p,stationId){
  const item=heldBy(s,p)
  if(!valid(item))return 'empty'
  if(!handActionReady(s,p)||!standing(p))return 'busy'
  for(const [id,stop] of Object.entries(supplyStops)){
    if(stationId!=null&&id!==stationId||stop.kind!==item.kind||p.zone!==stop.zone)continue
    const [x,y]=stop.at
    if(Math.hypot(x-p.x,(y-p.y)/depth)<=36)return 'ready'
  }
  return 'away'
}

export function storeSupply(s,p,expectedId,stationId){
  if(supplyStatus(s,p,stationId)!=='ready'||expectedId!=null&&expectedId!==p.heldSupply.id)return false
  const item=releaseSupply(s,p)
  item.stored=true
  change(s,portions[item.kind])
  return true
}
