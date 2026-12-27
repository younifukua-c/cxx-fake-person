import {counterHeight,counterLift,counterYaw,kitchenLayout} from './kitchen-layout.js'
import {depth} from './country-space.js'

export const spices=['salt','pepper','thyme','chilli','cumin','rosemary']
// Set the rack within reach behind the cups. The hood masks the
// upper labels against the wall and the work lamp sits to the right.
export const spiceRack={x:68,z:-8,width:50,depth:25}
export const shelfHeights=[94,125]
const heights=[17,22,18,16,19,20]
const vertical=Math.sqrt(1-depth*depth)
const c=Math.cos(counterYaw),s=Math.sin(counterYaw)

// Positions are relative to the turned cabinet, not the walking plane.
// The empty slot stays selectable while its jar is in the keeper's pouch.
export const spiceSlots=spices.map((id,index)=>{
  const column=index%3,h=heights[index]
  const local=[(column-1)*16.5,shelfHeights[Math.floor(index/3)],4]
  const u=local[0]+spiceRack.x,v=local[1],w=local[2]+spiceRack.z
  const x=kitchenLayout.pot[0]+u*c+w*s
  const floor=kitchenLayout.pot[1]+counterHeight*vertical+(w*c-u*s)*depth
  const base=v+counterLift,label=h*.45
  const bottom=floor-base*vertical
  return {id,local,h,label,column,x,floor,bottom,y:bottom-label*vertical,top:bottom-(h+2)*vertical}
})
