import {door} from '../core/property-space.js'
import {doorAmount} from '../core/doorways.js'
import {porchEntry,doorHeight} from '../core/door-space.js'
import {ground,group} from './estate-craft.js'
import {finishSurface} from './estate-surfaces.js'

// Keep the sill on the common walking plane. The rotating stile, both
// handles, inset panels and kick plate belong to one local hinge.
export function porchDoor(a){
  const {beam,rod,oval,scene}=a
  const {half,yaw,angle}=porchEntry
  const frame=ground(scene,...door.hall)
  frame.name='Porch threshold'
  frame.rotation.y=yaw
  const oak=0x845637,stain=0x62402b,iron=0x302d2a,brass=0xb18c50
  const jamb=group(frame)
  // A cut wall still has a thickness and a return to the timber post.
  // Keep the sill and the moving leaf on the exact door-space hinge.
  const reveal=group(frame)
  if(a.surfaces)a.surfaces.porchSiding=finishSurface('paint')
  reveal.name='Porch cutaway returns'
  for(const side of [-1,1]){
    const x=side*(half+34)
    beam(reveal,'wood',stain,x,58,-3,44,116,17)
    for(let i=0;i<7;i++)beam(reveal,'porchSiding',i%2?0x889693:0x8c9999,x,22+i*13.8,10,44,14.7,5,-.18)
    for(const edge of [-1,1])beam(reveal,'wood',stain,x+edge*21,61,13,4,113,5)
    beam(reveal,'wood',oak,x,8,6,45,15,9)
    beam(reveal,'wood',stain,side*(half+57),59,-1,10,118,22)
    beam(reveal,'wood',oak,x,119,0,56,7,34)
    beam(reveal,'wood',stain,side*(half+58),58,-27,12,116,38)
    beam(reveal,'wood',oak,side*(half+58),119,-27,16,7,40)
  }
  for(const x of [-half-6,half+6]){
    for(const [part,y,h] of [[frame,62,124],[jamb,201,154]]){
      beam(part,'wood',stain,x,y,0,11,h,17)
      for(const f of [-1,1])beam(part,'wood',oak,x,y,9*f,13,h,3)
    }
  }
  beam(jamb,'wood',oak,0,277,0,148,15,20)
  beam(frame,'wood',stain,0,1,0,132,3,18)
  beam(frame,'iron',brass,0,2.7,5,117,.8,4)
  const leaf=group(frame,half,0,0)
  leaf.name='Front door'
  const upper=group(leaf)
  for(const x of [-8,-107]){
    beam(leaf,'wood',oak,x,64,0,15,118,7)
    beam(upper,'wood',oak,x,195,0,15,144,7)
  }
  for(const [part,y,h] of [[leaf,16,22],[leaf,116,14],[upper,258,18]])
    beam(part,'wood',oak,-half,y,0,85,h,7)
  for(const [part,y,h] of [[leaf,68,82],[upper,186,126]]){
    beam(part,'wood',oak,-half,y,0,9,h,7)
    for(const x of [-35,-81]){
      beam(part,'wood',stain,x,y,0,38,h,4)
      for(const f of [-1,1]){
        beam(part,'wood',0x734a32,x,y,2*f,30,h-10,2)
        for(const side of [-1,1]){
          beam(part,'wood',oak,x+side*17,y,f*3,3,h-1,3)
          beam(part,'wood',oak,x,y+side*(h/2-2),f*3,36,3,3)
        }
      }
    }
  }
  for(const y of [29,136,238])rod(y>123?upper:leaf,'iron',iron,[0,y-8,-4],[0,y+8,-4],4)
  for(const side of [-1,1]){
    const x=14-2*half,y=doorHeight('front')
    beam(leaf,'iron',brass,x,y,4*side,9,25,2)
    rod(leaf,'iron',brass,[x,y,4*side],[x,y,11*side],4)
    oval(leaf,'iron',brass,x,y,12*side,5.5,5.5,5)
    oval(leaf,'iron',iron,x,y-8,5*side,1.1,2,1)
    beam(leaf,'iron',brass,-half,15,4*side,106,11,1)
  }
  return (life,exterior)=>{
    leaf.rotation.y=-angle*doorAmount(life,'front')
    // Cut above the handles with the facade, retaining the moving
    // lower panels and the visible distinction between open / closed.
    jamb.visible=upper.visible=exterior
    reveal.visible=!exterior
  }
}
