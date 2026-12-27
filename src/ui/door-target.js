import {depth} from '../core/country-space.js'
import {doorHandle,doorHeight,gateAngle,porchEntry} from '../core/door-space.js'
import {doorAmount} from '../core/doorways.js'
import {hayBarn} from '../core/estate-layout.js'
import {inBarn} from '../core/barn-space.js'
import {ironEntry} from '../core/property-line.js'
import {showPortico} from '../render/entry-bay.js'
import {bathScreen,doorPositions} from '../render/door-positions.js'

const rise=Math.sqrt(1-depth*depth)
const hall={zone:'hall',x:0,y:0}
const sides=[-1,1]
const nearLeaf=(origin,side)=>({zone:'yard',x:origin.x+side,y:origin.y})
// Screen-space inner edge of the west stone pier, including its depth.
const westPier=ironEntry.x-(ironEntry.post-25.5)*Math.cos(ironEntry.yaw)+25.5*Math.sin(ironEntry.yaw)

// Check this only after testing the hardware. A panel screens fixtures
// behind it, while an exposed part of the opening stays interactive.
export function onBathPanel(person,frame,u,v){
  if(person?.zone!=='hall'||!frame.hall||frame.eyes)return false
  const screen=bathScreen(person)
  if(!screen)return false
  const f=frame.hall,x=(u-f.x)/f.scale,y=(v-f.y)/f.scale
  for(const panel of screen.panels){
    if(x<panel.left||x>panel.right)continue
    const above=panel.base+screen.slope*x-y
    if(above>=0&&above<=screen.height)return true
  }
  return false
}

export function interiorHandle(person,frame,u,v){
  if(person?.zone!=='hall'||person.doorAction||!frame.hall)return
  const doors=doorPositions(person)
  if(!doors)return
  const f=frame.hall,pad=Math.min(6,7/f.scale)
  const x=(u-f.x)/f.scale,y=(v-f.y)/f.scale
  let hit,best=Infinity
  for(const [id,positions] of doors){
    for(const [a,b] of positions){
      const d=Math.hypot(a-x,Math.max(0,Math.abs(b-y)-7*rise))
      if(d>=best||d>3+pad)continue
      best=d
      hit={id,anchor:[f.x+f.scale*a,f.y+f.scale*b]}
    }
  }
  return hit
}

// Cast from the knob towards the fixed oblique camera. The exterior
// jamb is full height, while the indoor cut removes its upper section.
function behindJamb(angle){
  const {yaw,half}=porchEntry
  const arm=2*half-14
  const x=half-arm*Math.cos(angle)-12*Math.sin(angle)
  const z=12*Math.cos(angle)-arm*Math.sin(angle)
  return z<10&&x-(10-z)*Math.tan(yaw)<-half+.5
}

export function doorTarget(life,person,frame,u,v){
  if(!life||!person||person.doorAction||person.onLoft)return
  const outside=person.zone==='yard'
  if(!outside&&person.zone!=='hall')return
  let hit,best=Infinity
  function match(f,id,amount,point,radius,halfLength=0){
    const x=f.x+point[0]*f.scale
    const y=f.y+(point[1]-rise*doorHeight(id))*f.scale
    const dy=Math.max(0,Math.abs(v-y)-halfLength*rise*f.scale)
    const d=Math.hypot(u-x,dy)
    if(d>radius*f.scale+Math.min(7,5*f.scale)||d>=best)return
    best=d
    hit={id,amount,open:amount>=.5,anchor:[x,y]}
  }
  if(frame.hall){
    const amount=doorAmount(life,'front')
    const angle=porchEntry.angle*amount
    if(!outside||!showPortico(person,true)&&!behindJamb(angle)){
      const [x,y]=doorHandle(hall,'front',amount)
      const yaw=porchEntry.yaw-angle
      const dx=12*Math.sin(yaw),dy=12*depth*Math.cos(yaw)
      match(frame.hall,'front',amount,[x+dx,y+dy],5.5)
      // At a steep angle the rear knob clears the cut top rail.
      if(!outside&&(12-3.5)*depth>9*rise*Math.cos(yaw))match(frame.hall,'front',amount,[x-dx,y-dy],5.5)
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
    const knobX=x-side*c+6*s
    // The west latch turns away behind its pillar and ironwork. The
    // opposite leaf still presents an accessible knob throughout.
    if(c>0&&knobX>westPier)match(frame.yard,'gate',gate,[knobX,y+depth*(6*c+side*s)],8)
  }
  return hit
}
