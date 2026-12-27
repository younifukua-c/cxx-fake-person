import {depth} from './country-space.js'
import {door} from './property-space.js'
import {atBarn,hayBarn,yardPoint} from './estate-layout.js'
import {barnLocal} from './barn-space.js'
import {gateOffset,ironEntry} from './property-line.js'

// A positive normal points out of the house, estate or barn.
export const porchEntry={yaw:.43,half:58,angle:1.53}
export const gateAngle=1.46
// In reach of the right-hand bolt, on the estate side of the gate.
export const latchStand={at:yardPoint(ironEntry,11,-62),face:Math.PI/2-ironEntry.yaw}
const span=ironEntry.post-26
const ca=Math.cos(porchEntry.yaw),sa=Math.sin(porchEntry.yaw)
const entries={
  front:{height:114,inside:120,outside:67,half:70},
  gate:{height:121,inside:167,outside:74,half:93},
  barn:{height:145,inside:68,outside:99,half:136}
}
export const doorHeight=id=>entries[id].height
export const doorWidth=id=>entries[id].half

export function doorLocal(zone,id,x,y){
  if(id==='barn')return barnLocal(x,y)
  if(id==='gate')return gateOffset(x,y)
  const dx=x-door[zone][0],dz=(y-door[zone][1])/depth
  return [ca*dx-sa*dz,sa*dx+ca*dz]
}

function place(zone,id,u,z){
  if(id==='barn')return atBarn(u,z)
  if(id==='gate')return yardPoint(ironEntry,u,z)
  return [door[zone][0]+ca*u+sa*z,door[zone][1]+depth*(ca*z-sa*u)]
}

export function doorSide(p,id){
  if(id==='front')return p.zone==='hall'?-1:1
  return p.zone==='yard'&&doorLocal(p.zone,id,p.x,p.y)[1]>0?1:-1
}
export const porchPoint=(along,out)=>place('yard','front',along,out)

// The inner gate leaves need room to swing back into the driveway.
export const doorStop=(id,side)=>entries[id][side<0?'inside':'outside']
export function doorStand(p,id){
  const zone=id==='front'&&p.zone==='hall'?'hall':'yard'
  const side=doorSide(p,id)
  return {zone,at:place(zone,id,0,side*doorStop(id,side))}
}
export function doorFacing(p,id){
  const [x,y]=place(p.zone,id,0,0)
  return Math.atan2((y-p.y)/depth,x-p.x)
}

export function doorHandle(p,id,amount=0){
  const zone=id==='front'&&p.zone==='hall'?'hall':'yard'
  const [u]=doorLocal(zone,id,p.x,p.y)
  const hand=u<0?-1:1
  if(id==='barn')return place(zone,id,hand*(22+amount*(hayBarn.opening/2+2)),34)
  if(id==='gate'){
    const angle=amount*gateAngle
    return place(zone,id,hand*(span-(span-11)*Math.cos(angle)),-(span-11)*Math.sin(angle))
  }
  const {half,angle}=porchEntry
  return place(zone,id,half-(half*2-14)*Math.cos(angle*amount),-(half*2-14)*Math.sin(angle*amount))
}

// Test the swept area, not only the closed plane. A stationary visitor in
// the road is outside the estate and cannot move the gate or hold it open.
export function inDoorSweep(p,id,closedOnly=false){
  if(p.private||p.absent||p.zone!=='yard'&&!(id==='front'&&p.zone==='hall'))return false
  const [u,z]=doorLocal(p.zone,id,p.x,p.y)
  if(closedOnly)return Math.abs(u)<=doorWidth(id)&&Math.abs(z-(id==='barn'?18:0))<26
  if(id==='barn')return Math.abs(u)<204&&Math.abs(z-18)<57
  if(id==='gate')return Math.abs(u)<span+26&&z<45&&z>-158
  return Math.abs(u)<porchEntry.half+27&&z<43&&z>-112
}
