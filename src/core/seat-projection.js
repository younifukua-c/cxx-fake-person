import {depth,actorScale} from './gait.js'
import {furniture} from './furniture.js'
import {feet} from './walk-plane.js'

export const diningPadHeight=57.5
const standingHip=646,vertical=Math.sqrt(1-depth*depth)
const pads=new Map([
  ...Object.values(furniture.dining.seats).map(place=>[place,{surface:diningPadHeight,thigh:82}]),
  [furniture.stool.seat,{surface:63,thigh:96}]
])

export function seatOffset(p){
  const weight=p.gait?.seat??0
  const place=p.seatContact
  // A seat is fixed in the room. Only the thigh follows the occupant's
  // scale, including when different people take turns on the same stool.
  const pad=place?.surface!=null?place:pads.get(place)
  const drop=pad?standingHip-pad.thigh-pad.surface/actorScale(p):place?.drop??231
  const back=place?.hipDistance!=null?place.hipDistance/actorScale(p):place?.setback??259
  return {back:back*weight,drop:drop*weight}
}

// The head and torso follow the pelvis, including during the turn to stand.
// Project the same setback and vertical travel as the animated character.
export function seatedPosition(person){
  const {back,drop}=seatOffset(person),scale=actorScale(person)
  return {zone:person.zone,x:person.x-back*scale*Math.cos(person.heading),
    y:feet(person)-back*scale*Math.sin(person.heading)*depth,height:person.height-drop*scale}
}

export function cushionPoint(p){
  const {back,drop}=seatOffset(p)
  const scale=actorScale(p),offset=p.seatContact?.thigh??pads.get(p.seatContact)?.thigh??102
  return [p.x-back*Math.cos(p.heading)*scale,
    p.gait.y-(back*Math.sin(p.heading)*depth+(standingHip-drop-offset)*vertical)*scale]
}
