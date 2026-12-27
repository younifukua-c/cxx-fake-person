import {yard} from '../core/grounds.js'
import {doorLocal,porchEntry} from '../core/door-space.js'
import {doorAmount} from '../core/doorways.js'
import {depth} from '../core/country-space.js'
import {door,groundPoint,yardOrigin} from '../core/property-space.js'
import {planPoint} from '../core/plan-angle.js'

// A leaf is a vertical rectangle. Project both bottom corners so a
// reversed view swaps the near and far ends without changing its height.
export function onPanel(f,u,v,x0,y0,x1,y1,height){
  const [left,start]=planPoint(f,x0,y0),[right,end]=planPoint(f,x1,y1)
  if(Math.abs(right-left)<.001)return false
  const t=(u-left)/(right-left)
  if(t<0||t>1)return false
  const above=start+(end-start)*t-v
  return above>=0&&above<=height*f.scale
}

// The hall cutaway keeps the lower leaf and knob. Only visible wood
// occludes a click, so an open doorway remains walkable from either side.
const {half,yaw,angle}=porchEntry
const hingeX=door.hall[0]+half*Math.cos(yaw),hingeY=door.hall[1]-depth*half*Math.sin(yaw)
const rise=Math.sqrt(1-depth*depth)
const panelHeight={yard:267*rise,hall:123*rise}
export function onPorchPanel(life,person,frame,u,v){
  if(!frame.hall||frame.eyes)return false
  const f=frame.hall,bearing=yaw-angle*doorAmount(life,'front')
  if(f.angle)return onPanel(f,u,v,hingeX,hingeY,hingeX-2*half*Math.cos(bearing),
    hingeY+depth*2*half*Math.sin(bearing),panelHeight[person.zone])
  const along=(hingeX-(u-f.x)/f.scale)/Math.cos(bearing)
  if(along<0||along>half*2)return false
  const above=hingeY+along*depth*Math.sin(bearing)-(v-f.y)/f.scale
  return above>0&&above<panelHeight[person.zone]
}

// Entry porch has a 266-wide deck. Only the floor around its angled
// threshold overlaps the hall projection. Keep room objects, the old
// single-night stage and distant walking targets on their original map.
const halfDeck=133,deckDepth=221,sillEpsilon=.001
export function walkPoint(frame,u,v){
  const hit=groundPoint(frame,u,v)
  if(!frame.hall||frame.eyes||hit.zone!=='hall')return hit
  const [x,y]=hit.local
  const [along,out]=doorLocal('hall','front',x,y)
  if(Math.abs(along)>halfDeck||out>deckDepth||out< -sillEpsilon)return hit
  // At the shared sill the camera still knows which side we came from.
  const fromYard=frame.yard&&frame.x===frame.yard.x&&frame.y===frame.yard.y
  if(out<=sillEpsilon&&!fromYard)return hit
  const local=[x-yardOrigin[0],y-yardOrigin[1]]
  return yard.walkable(local)?{zone:'yard',local}:hit
}
