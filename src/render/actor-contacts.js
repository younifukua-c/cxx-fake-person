import {depth,actorScale} from '../core/gait.js'
import {furniture} from '../core/furniture.js'

// Local miniature units. +Y is up, +Z is forward. Index zero is the
// character's right. Both lodge styles use the same joints and palm socket.
export const palm=Object.freeze([0,-49,5])
export const grip=Object.freeze([-9,-45,2])
const handleCurl=[.315,.405,.36,.245,.22]
export function graspHandle({fingers},thumb){
  thumb.rotation.set(-.67,0,.61)
  for(const [i,finger] of fingers.entries())finger.rotation.z=handleCurl[i]
}
export {shoulderOffset} from '../core/actor-spec.js'
export const vertical=Math.sqrt(1-depth*depth)

export function projectBowl(p,{bowl,root}){
  if(!bowl.visible){p.bowlRim=null;return}
  bowl.updateWorldMatrix(true,false)
  const m=bowl.matrixWorld.elements,base=root.parent.matrixWorld.elements
  const scale=actorScale(p)
  const u=i=>m[12+i]-base[12+i]+26*m[4+i]
  p.bowlRim=[u(0)*scale,(depth*u(2)-vertical*u(1))*scale]
}

export const diningPadHeight=57.5
const standingHip=646
const pads=new Map([
  ...Object.values(furniture.dining.seats).map(place=>[place,{surface:diningPadHeight,thigh:82}]),
  [furniture.fireside.seat,{surface:57.5,thigh:92}],
  [furniture.stool.seat,{surface:63,thigh:96}]
])

export function seatOffset(p){
  const weight=p.gait?.seat??0
  const place=p.seatContact
  // A seat is fixed in the room. Only the thigh follows the occupant's
  // scale, including when different people take turns on the same stool.
  const pad=pads.get(place)
  const drop=pad?standingHip-pad.thigh-pad.surface/actorScale(p):place?.drop??231
  return {back:(place?.setback??259)*weight,drop:drop*weight}
}

export function cushionPoint(p){
  const {back,drop}=seatOffset(p)
  const scale=actorScale(p),offset=pads.get(p.seatContact)?.thigh??102
  return [p.x-back*Math.cos(p.heading)*scale,
    p.gait.y-(back*Math.sin(p.heading)*depth+(standingHip-drop-offset)*vertical)*scale]
}
