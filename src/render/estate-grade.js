import {walkingHeight} from '../core/terrain.js'
import {yardOrigin} from '../core/property-space.js'
import {doorLocal} from '../core/door-space.js'
import {deckOffset} from './entry-bay.js'

export const yardLevel=-21

// Soles, the character root and dropped objects share the same stair rise.
export function grade(x,y,zone){
  if(zone==='hall')return 0
  if(zone==='yard'){
    const rise=walkingHeight(x-yardOrigin[0],y-yardOrigin[1])
    if(rise)return yardLevel+rise
  }
  const [along,out]=doorLocal('hall','front',x,y)
  if(out< -20)return yardLevel
  const descent=Math.max(0,Math.min(1,Math.max((out-deckOffset-109)/74,(Math.abs(along)-115)/52)))
  return yardLevel*descent
}
