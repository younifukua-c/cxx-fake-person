import {perception} from './senses.js'
import {sites} from './grounds.js'
import {stops} from './room.js'
import {seats} from './furniture.js'
import {bedroomItems} from './bedroom-layout.js'
import {rackAt} from './seasoning.js'
import {kitchenStations} from './kitchen-layout.js'
import {bathFixtures,primaryFixtures,primaryLanding} from './wash-layout.js'
import {inPrimaryBath} from './primary-bath.js'
import {feet} from './walk-plane.js'

// Sight is evaluated at the foot of an object, never the floating artwork.
// Only the approach point is shared with movement. Each action still checks
// its own requirements (supplies, energy, queues and occupancy) on arrival.
export const roomPoints={
  ...Object.fromEntries(Object.entries({...primaryFixtures,...bathFixtures}).map(([id,item])=>[id,item.at])),
  pantry:rackAt,
  ...Object.fromEntries(Object.entries(kitchenStations).map(([id,item])=>[id,item.at])),
  ...Object.fromEntries(Object.entries(bedroomItems).map(([id,item])=>[id,item.at])),
  phone:stops.phone,tv:stops.tv,radio:stops.radio,kitchen:stops.mother,cups:stops.mother,
  ledger:stops.desk,rates:stops.phone,
  ...Object.fromEntries(Object.entries(seats).map(([id,seat])=>[id,seat.approach])),
  drawer:stops.drawer,store:stops.store,exit:stops.exit,stove:stops.stove,map:stops.map
}
export function placePoint(id,hero){
  if(id==='primaryDoor'&&hero?.zone==='hall'&&inPrimaryBath(hero.x,feet(hero)))return primaryLanding(true)
  return roomPoints[id]??sites[id].at
}
export const placeZone=id=>id==='indoor'||Object.hasOwn(roomPoints,id)?'hall':'yard'
export function visiblePlace(hero,id){
  if(hero.absent||hero.private||hero.zone!==placeZone(id))return false
  if(hero.zone==='hall'&&id!=='primaryDoor'&&inPrimaryBath(hero.x,feet(hero))!==Object.hasOwn(primaryFixtures,id))return false
  if(id==='map'&&hero.seat?.startsWith('dining-'))return true
  const [x,y]=placePoint(id,hero)
  if(seats[id]&&hero.seat!==id&&Math.hypot(hero.x-x,(hero.y-y)*1.65)>130)return false
  return perception(hero,{x,y},true)>=.42
}
export function inReach(hero,id){
  if(hero.walking||hero.active||hero.private||hero.absent||hero.zone!==placeZone(id))return false
  if(id==='map'&&hero.seat?.startsWith('dining-'))return true
  const [x,y]=placePoint(id,hero)
  return Math.hypot(hero.x-x,hero.y-y)<=36
}
