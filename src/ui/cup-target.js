import {depth} from '../core/country-space.js'
import {flightOf} from '../core/hand-state.js'
import {planPoint} from '../core/plan-angle.js'
import {counterHeight} from '../core/kitchen-layout.js'
import {cupSource,sourceIds} from '../core/cup-sources.js'
import {shelfFoot,tableFoot,diningTableHeight} from '../render/cup-positions.js'

const rise=Math.sqrt(1-depth*depth)
const radius=29*.208,lip=60*.208*rise

// The fallen mug rests on its rim, with the handle to the left of its
// local axis. Project the cylinder and its handle after the plan turn.
function fallenHit(yaw,dx,dy,pad){
  const x=Math.sin(yaw),z=Math.cos(yaw),y=z*depth
  const len=Math.hypot(x,y),r=30*.208
  dy+=r*rise
  const along=Math.max(0,Math.abs(dx*x+dy*y)/len-lip*.5*len/rise)
  const across=(dy*x-dx*y)/len
  if((along/(r*Math.abs(z)*rise+pad))**2+(across/(r+pad))**2<=1)return true
  const side=-dx*z+dy*x/depth,axis=dx*x+dy*z/depth
  return side>0&&side<=55*.208+pad&&Math.abs(axis)<=23*.208+pad
}

// Heights must follow the world-space pivot while the plan rotates. End-on
// rows overlap, so only the frontmost cylinder can own a given pixel.
export function cupTarget(cups,frame,u,v,zone,shelfVisible=true){
  const f=frame?.[zone]
  if(!(f?.scale>0))return null
  const pad=Math.min(2,3/f.scale)
  let front=-Infinity,hit=null
  for(const [slot,c] of cups.entries()){
    const rack=c.place==='kitchen',table=c.place==='table'
    if(c.zone!==zone||c.place==='hand'||rack&&!shelfVisible||flightOf(c))continue
    const [x,y]=rack?shelfFoot(slot):table?tableFoot():[c.x,c.y]
    const h=rise*(rack?counterHeight:table?diningTableHeight:c.height||0)
    const [cx,cy]=planPoint(f,x,y+h,h)
    const dx=(u-cx)/f.scale,dy=Math.max(0,(v-cy)/f.scale,(cy-v)/f.scale-lip)
    if(c.fallenYaw!=null){
      if(!fallenHit(c.fallenYaw-(f.angle||0),dx,(v-cy)/f.scale,pad))continue
    }else if((dx/(radius+pad))**2+(dy/(radius*depth+pad))**2>1)continue
    const z=cy+h*f.scale
    if(z<=front)continue
    front=z
    hit={cup:c,anchor:[cx,cy-lip*f.scale]}
  }
  return hit
}

export function sourceTarget(frame,u,v,zone,shelfVisible=true){
  const f=frame?.[zone]
  if(!(f?.scale>0))return null
  for(const id of sourceIds){
    const {point,height,kind,zone:area}=cupSource(id)
    if(zone!==area||!shelfVisible&&(id==='basin'||id==='kitchen'))continue
    const [x,y]=planPoint(f,...point,height*rise)
    const kettle=kind==='boiled',tap=kind==='tap'
    const r=kettle?10:tap?11:18
    const dy=(v-y)/f.scale
    if(Math.abs(u-x)<=r*f.scale&&dy<r*depth&&dy>-(tap?30:kettle?24:17))return {id,anchor:[x,y-r*f.scale]}
  }
  return null
}
