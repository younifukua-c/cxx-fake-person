import {depth} from '../core/country-space.js'
import {planPoint} from '../core/plan-angle.js'
import {spiceSlots,shelfHeights} from '../core/spice-layout.js'

// Project each upright jar as a cylinder with elliptical end caps. Keep
// the pointer allowance in screen units so zooming preserves shelf gaps.
export function jarTarget(lifeState,frame,u,v){
  const f=frame?.hall
  if(!lifeState||!f||!(f.scale>0))return null
  const pad=Math.min(1.5,2/f.scale)
  let nearest=null,front=-Infinity
  for(const slot of spiceSlots){
    if(lifeState.placed?.[slot.id])continue
    const [x,y]=planPoint(f,slot.x,slot.floor,slot.floor-slot.y)
    const dx=(u-x)/f.scale,dy=Math.max(slot.top-slot.y+(y-v)/f.scale,0,slot.y-slot.bottom+(v-y)/f.scale)
    const distance=(dx/(6.1+pad))**2+(dy/(6.1*depth+pad))**2
    if(!(distance<=1))continue
    // End-on shelves can stack the jars in screen space. Only the
    // nearest label in the row is accessible through that pixel.
    const z=y+(slot.floor-slot.y)*f.scale
    if(z<=front)continue
    front=z
    nearest={id:slot.id,x,y,below:slot.local[1]===shelfHeights[0],clearance:(slot.bottom-slot.top)*.65*f.scale}
  }
  return nearest
}
