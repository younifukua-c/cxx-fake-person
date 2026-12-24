import {depth,actorScale} from '../core/gait.js'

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

export function seatOffset(p){
  const weight=p.gait?.seat??0
  return {back:(p.seatContact?.setback??259)*weight,drop:(p.seatContact?.drop??231)*weight}
}

export function cushionPoint(p){
  const {back,drop}=seatOffset(p)
  const scale=actorScale(p)
  return [p.x-back*Math.cos(p.heading)*scale,
    p.gait.y-(back*Math.sin(p.heading)*depth+(646-drop-102)*vertical)*scale]
}
