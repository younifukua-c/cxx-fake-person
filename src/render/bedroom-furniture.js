import {group} from './estate-craft.js'
import {closetHooks,drawerSlot} from './bedroom-rack.js'
import {centimeters} from '../core/home-scale.js'
import {trackHandle} from './house-reach.js'
import {smooth} from '../core/gait.js'

const brass=0xbf9052,dark=0x472819,oak=0x7d4a2b,trim=0x9a663e

export function lampPull(a,p,x,y,z,room){
  const chain=group(p,x,y+28,z+18)
  const handle=group(chain,0,-15,0)
  handle.name=room+'Light grip'
  a.rod(chain,'brass',brass,[0,0,0],[0,-15,0],.47)
  a.oval(handle,'brass',brass,0,0,0,1.7,2.7,1.7)
  return (time,state,people=[])=>{
    const person=people.find(p=>p.active?.fixture===room+'Light')
    const u=person?.active.started?person.phase/person.active.duration:0
    chain.scale.y=1+.22*smooth(.32,.58,u)*(1-smooth(.62,.81,u))
    if(person)trackHandle(person.active.homeReach,handle)
  }
}

// The hand arrives first. Only the completed action changes saved state.
// If interrupted, the panel eases back to its last committed position.
function slide(part,key,axis,travel,handle){
  let last,phase=0
  const origin=part.position[axis]
  return (time,state,people=[])=>{
    const target=state?.open?.[key]?1:0
    const person=people.find(p=>p.active?.fixture===key)
    const change=last==null||time<last?1:Math.max(0,time-last)*3.6
    last=time
    if(person?.active.started){
      const u=smooth(.27,.84,person.phase/person.active.duration)
      phase=person.active.opening?u:1-u
    }else phase+=Math.max(-change,Math.min(change,target-phase))
    part.position[axis]=origin+travel*phase
    if(person)trackHandle(person.active.homeReach,handle)
  }
}

// Sliding raised-panel fronts keep the aisle clear even with the cupboard open.
export function wardrobe(a,wall,room,axis){
  const p=group(wall,axis,0,38),{beam,rod,oval}=a
  p.name=room+' wardrobe'
  a.shade(p,0,6,167,124)
  const height=centimeters(188),caseTop=height-8
  beam(p,'wood',dark,0,(caseTop+4)/2,-31,110,caseTop-4,6)
  for(const side of [-1,1]){
    beam(p,'wood',oak,side*55,(caseTop+3)/2,0,6,caseTop-3,65)
    for(const z of [-24,25])beam(p,'wood',dark,side*50,7,z,10,14,10)
  }
  for(const [y,w,h,d] of [[12,119,10,70],[22,114,3,66],[46,109,5,60],
    [187,118,6,68],[caseTop+2.5,123,5,71],[height-1.5,126,3,74]])
    beam(p,'wood',w===123?trim:oak,0,y,0,w,h,d)
  // Above the working bays the open shelf carries folded spare bedding.
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const y=195+i*9
      const tone=[0x746052,0xc7ad87,0xbfb7a1][i]
      beam(p,'linen',tone,s*25,y,1,40,8,45)
      oval(p,'linen',tone,s*25,y,23,20,4.5,4)
    }
  }
  // Keep the long right-hand bay clear below the shelf.
  beam(p,'wood',oak,-26,153,0,52,4,61)
  beam(p,'wood',dark,0,116,0,2,135,57)
  rod(p,'brass',brass,[-53,144,0],[0,144,0],2)
  rod(p,'brass',brass,[8,146,-26],[8,146,0],1.1)
  rod(p,'brass',brass,[8,146,0],[8,151,0],1.1)
  closetHooks(a.scene,p,room)
  const colors=[0x4a554b,0x844939,0x697a8a,0xa88c65,0x514339,0x9a9081]
  for(let i=0;i<3;i++){
    const x=-42+i*15
    rod(p,'brass',brass,[x,144,0],[x,136,0],1.4)
    for(const s of [-1,1])rod(p,'wood',oak,[x,136,0],[x,129,s*20],2)
    oval(p,'linen',colors[i],x,97,1,10,37+i%3*2,21)
    beam(p,'linen',colors[i],x,86,1,14,63,37)
    for(const s of [-1,1])oval(p,'linen',colors[i],x+s*4,89,20,3.6,31,3)
  }
  for(const sign of [-1,1]){
    if(sign<0)for(let j=0;j<3;j++)beam(p,'linen',colors[j+2],-28+j,160+j*8,0,42,7,41)
    beam(p,'wood',oak,sign*27,33,31,52,21,4)
    oval(p,'brass',brass,sign*26,33,36,2,2,3)
  }
  function panel(parent,x,z){
    beam(parent,'wood',oak,x,116,z,54,136,4)
    for(const side of [-1,1]){
      beam(parent,'wood',dark,x+side*24,116,z+3,5,136,4)
      for(const [y,h] of [[85,56],[150,56]]){
        beam(parent,'wood',trim,x+side*19,y,z+3,1.8,h,3)
        beam(parent,'wood',trim,x,y+side*h/2,z+3,40,2,3)
      }
    }
    beam(parent,'wood',dark,x,117,z+3,51,6,4)
    beam(parent,'brass',brass,x-17,107,z+5,4,14,1)
    if(parent===p)oval(parent,'brass',brass,x-17,107,z+7,2,3,2)
  }
  panel(p,-27,31)
  const front=group(p)
  panel(front,27,42)
  const grip=group(front,10,107,56)
  grip.name=room+'Closet grip'
  for(const y of [-8,8])rod(grip,'brass',brass,[0,y,-9],[0,y,0],1.5)
  rod(grip,'brass',brass,[0,-9,0],[0,9,0],1.7)
  return slide(front,room+'Closet','x',-50,grip)
}

export function bedsideDetails(a,p,room){
  const {beam,oval}=a,drawer=group(p,0,35,0)
  drawer.name=room+' drawer tray'
  for(const s of [-1,1])beam(drawer,'wood',oak,s*19,0,6,2,12,31)
  beam(drawer,'wood',dark,0,0,-10.5,40,12,2)
  beam(drawer,'wood',dark,0,-6,4,40,2,34)
  beam(drawer,'wood',oak,0,0,24,45,16,5)
  const grip=group(drawer,0,0,35)
  grip.name=room+'Drawer grip'
  a.rod(grip,'brass',brass,[0,0,-9],[0,0,0],1.7)
  oval(grip,'brass',brass,0,0,0,3.5,3.5,2.5)
  beam(drawer,'matte',0xdec79c,0,-4,-3,21,2,10,0,.1)
  drawerSlot(a.scene,drawer,room)
  return slide(drawer,room+'Drawer','z',23,grip)
}

export function roomRunner(a,wall,room){
  const family=room==='family'
  const {beam}=a,p=group(wall,family?229:237,1,351)
  const wool=family?0x844934:0x3e565c,sand=0xbd9560
  beam(p,'linen',wool,0,0,0,310,1,116)
  for(const s of [-1,1]){
    for(const offset of [0,6]){
      beam(p,'linen',sand,0,.65,s*(53-offset),296,.25,2)
      beam(p,'linen',sand,s*(148-offset),.65,0,2,.25,108)
    }
    for(let j=-24;j<=24;j++)beam(p,'linen',sand,158*s,.14,j*2.2,7+j%3,.6,1.2)
  }
  for(let i=-3;i<=3;i++){
    beam(p,'linen',sand,i*40,.69,0,24,.32,24,0,.785)
    beam(p,'linen',wool,i*40,.98,0,19,.32,19,0,.785)
  }
}
