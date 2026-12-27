import {depth} from '../core/country-space.js'
import {spiceSlots,shelfHeights} from '../core/spice-layout.js'

// Project each upright jar as a cylinder with elliptical end caps. Keep
// the pointer allowance in screen units so zooming preserves shelf gaps.
export function jarTarget(lifeState,frame,u,v){
  const f=frame?.hall
  if(!lifeState||!f||!(f.scale>0))return null
  const x=(u-f.x)/f.scale,y=(v-f.y)/f.scale
  const pad=Math.min(1.5,2/f.scale)
  for(const slot of spiceSlots){
    const dx=x-slot.x,dy=Math.max(slot.top-y,0,y-slot.bottom)
    if((dx/(6.1+pad))**2+(dy/(6.1*depth+pad))**2<=1)
      return {id:slot.id,x:f.x+slot.x*f.scale,y:f.y+slot.y*f.scale,
        below:slot.local[1]===shelfHeights[0],clearance:(slot.bottom-slot.top)*.65*f.scale}
  }
  return null
}
