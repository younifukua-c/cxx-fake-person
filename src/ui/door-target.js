import {depth} from '../core/country-space.js'
import {doorHandle,doorHeight,gateAngle,porchEntry} from '../core/door-space.js'
import {doorAmount} from '../core/doorways.js'
import {hayBarn} from '../core/estate-layout.js'
import {inBarn} from '../core/barn-space.js'
import {ironEntry,gateOffset} from '../core/property-line.js'
import {showPortico} from '../render/entry-bay.js'
import {bathScreen,doorPositions,pocketGrip} from '../render/door-positions.js'
import {planPoint} from '../core/plan-angle.js'
import {onPanel} from './porch-ground.js'

const rise=Math.sqrt(1-depth*depth)
const hall={zone:'hall',x:0,y:0}
const sides=[-1,1]
const nearLeaf=(origin,side)=>({zone:'yard',x:origin.x+side,y:origin.y})

// Check this only after testing the hardware. A panel screens fixtures
// behind it, while an exposed part of the opening stays interactive.
export function onBathPanel(person,frame,u,v){
  if(person?.zone!=='hall'||!frame.hall||frame.eyes)return false
  const screen=bathScreen(person)
  if(!screen)return false
  for(const {left,right,base} of screen.panels){
    if(left>=right)continue
    if(onPanel(frame.hall,u,v,left,base+screen.slope*left,right,base+screen.slope*right,screen.height))return true
  }
  return false
}

export function interiorHandle(person,frame,u,v){
  if(person?.zone!=='hall'||person.doorAction||!frame.hall)return
  const doors=doorPositions(person)
  if(!doors)return
  const f=frame.hall,pad=Math.min(6,7/f.scale)
  const h=pocketGrip.height*rise
  let hit,best=Infinity
  for(const [id,positions] of doors){
    for(const [a,b] of positions){
      const [x,y]=planPoint(f,a,b+h,h)
      const d=Math.hypot((u-x)/f.scale,Math.max(0,Math.abs(v-y)/f.scale-7*rise))
      if(d>=best||d>3+pad)continue
      best=d
      hit={id,anchor:[x,y]}
    }
  }
  return hit
}

// Cast from the knob towards the oblique camera. The exterior
// jamb is full height, while the indoor cut removes its upper section.
function behindJamb(angle,view,side){
  const {yaw,half}=porchEntry
  const arm=2*half-14
  if(Math.cos(yaw-view)<=0)return true
  const x=half-arm*Math.cos(angle)-side*12*Math.sin(angle)
  const z=side*12*Math.cos(angle)-arm*Math.sin(angle)
  return z<10&&Math.abs(x-(10-z)*Math.tan(yaw-view))>half-.5
}

// Intersect the sight line with both square stone piers in gate space.
function behindPier(point,view){
  const [x,z]=gateOffset(...point),half=25.5
  const dx=Math.sin(view-ironEntry.yaw),dz=Math.cos(view-ironEntry.yaw)
  if(Math.abs(dz)<1e-7)return Math.abs(z)<half
  const a=(-half-z)/dz,b=(half-z)/dz
  const near=Math.max(0,Math.min(a,b)),far=Math.max(a,b)
  if(near>far)return false
  const left=x+Math.min(near*dx,far*dx),right=x+Math.max(near*dx,far*dx)
  return sides.some(s=>left<=s*ironEntry.post+half&&right>=s*ironEntry.post-half)
}

export function doorTarget(life,person,frame,u,v){
  if(!life||!person||person.doorAction||person.onLoft)return
  const outside=person.zone==='yard'
  if(!outside&&person.zone!=='hall')return
  let hit,best=Infinity
  function match(f,id,amount,point,radius,halfLength=0){
    const [x,y]=planPoint(f,point[0],point[1],rise*doorHeight(id))
    const dy=Math.max(0,Math.abs(v-y)-halfLength*rise*f.scale)
    const d=Math.hypot(u-x,dy)
    if(d>radius*f.scale+Math.min(7,5*f.scale)||d>=best)return
    best=d
    hit={id,amount,open:amount>=.5,anchor:[x,y]}
  }
  if(frame.hall){
    const amount=doorAmount(life,'front')
    const angle=porchEntry.angle*amount
    const view=frame.hall.angle??0,yaw=porchEntry.yaw-angle
    const facing=Math.cos(yaw-view),side=facing<0?-1:1
    if(!outside||!showPortico(person,true)&&!behindJamb(angle,view,side)){
      const [x,y]=doorHandle(hall,'front',amount)
      const dx=side*12*Math.sin(yaw),dy=side*12*depth*Math.cos(yaw)
      match(frame.hall,'front',amount,[x+dx,y+dy],5.5)
      // At a steep angle the rear knob clears the cut top rail.
      if(!outside&&(12-3.5)*depth>9*rise*Math.abs(facing))match(frame.hall,'front',amount,[x-dx,y-dy],5.5)
    }
  }
  if(!outside||!frame.yard)return hit
  const barn=doorAmount(life,'barn'),gate=doorAmount(life,'gate')
  const hidden=inBarn(person.x,person.y)
  for(const side of sides){
    if(!hidden)match(frame.yard,'barn',barn,doorHandle(nearLeaf(hayBarn,side),'barn',barn),4,16)
    const [x,y]=doorHandle(nearLeaf(ironEntry,side),'gate',gate)
    const yaw=ironEntry.yaw-side*gateAngle*gate
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const knob=[x-side*c+6*s,y+depth*(6*c+side*s)],view=frame.yard.angle??0
    if(Math.cos(yaw-view)>0&&!behindPier(knob,view))match(frame.yard,'gate',gate,knob,8)
  }
  return hit
}
