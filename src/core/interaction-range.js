import {perception} from './senses.js'
import {sites} from './grounds.js'
import {stops} from './room.js'

// Sight is evaluated at the foot of an object, never the floating artwork.
// Only the approach point is shared with movement. Each action still checks
// its own requirements (supplies, energy, queues and occupancy) on arrival.
export const roomPoints={
  phone:stops.phone,tv:stops.tv,radio:stops.radio,kitchen:stops.mother,
  drawer:stops.drawer,store:stops.store,exit:stops.exit,stove:stops.stove,map:stops.map
}
export const placePoint=id=>roomPoints[id]??sites[id].at
export const placeZone=id=>id==='indoor'||Object.hasOwn(roomPoints,id)?'hall':'yard'
export function visiblePlace(hero,id){
  if(hero.absent||hero.private||hero.zone!==placeZone(id))return false
  const [x,y]=placePoint(id)
  return perception(hero,{x,y},true)>=.42
}
export function inReach(hero,id){
  if(hero.walking||hero.active||hero.private||hero.absent||hero.zone!==placeZone(id))return false
  const [x,y]=placePoint(id)
  return Math.hypot(hero.x-x,hero.y-y)<=36
}
