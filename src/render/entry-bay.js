import {door} from '../core/property-space.js'
import {doorLocal,porchEntry} from '../core/door-space.js'
import {depth} from '../core/country-space.js'
import {homeWindows} from '../core/home-windows.js'

// Project the working hinge line into the axes used by the south wall and
// roof. The house and the porch have slightly different bearings.
const [x,y,u,v]=homeWindows.loungeWindow.wall
const yaw=Math.atan2((y-v)/depth,u-x),c=Math.cos(yaw),s=Math.sin(yaw)
const dx=door.hall[0]-x,dz=(door.hall[1]-y)/depth
export const entrance={x:dx*c-dz*s,z:dx*s+dz*c,yaw:porchEntry.yaw-yaw,half:porchEntry.half+12}
export const deckOffset=108

// Each side wall runs from an existing house corner to the corner of the
// projecting entrance. Both the siding and the lining use this same axis.
export function entryReturnSpan(side){
  const edge=1340-entrance.x+side*204
  const [a,b]=side<0?[1197,736]:homeWindows.landingWindow.wall.slice(2)
  const ox=(a-x)*c-(b-y)/depth*s,oz=(a-x)*s+(b-y)/depth*c
  const rx=entrance.x+Math.cos(entrance.yaw)*edge-ox
  const rz=entrance.z-Math.sin(entrance.yaw)*edge-oz
  return {edge,x:ox,z:oz,yaw:Math.atan2(rx,rz),length:Math.hypot(rx,rz)}
}

// Test the projected pediment, including the head and shoulders of a
// walker near either post. Use a wider exit margin to avoid edge flicker.
export function showPortico(hero,visible){
  if(!hero)return true
  if(hero.zone==='hall')return false
  const margin=visible?0:18
  const dx=hero.x-door.yard[0]
  const [,out]=doorLocal('yard','front',hero.x,hero.y)
  const centre=Math.sin(porchEntry.yaw)*(deckOffset+106)
  return Math.abs(dx-centre)>208+margin||out>deckOffset+144+margin||out< -198-margin
}
