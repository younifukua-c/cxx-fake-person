import * as T from '/three/three.module.js'
import {noise} from './garden-craft.js'
import {ground,group,depth} from './estate-craft.js'
import {ironEntry,perimeter,enclosure} from '../core/property-line.js'

const iron=0x353736,brass=0xb1864e,cap=0x938570
const stone=[0x6d685e,0x797065,0x625e56,0x70675e]
const tip=new T.ConeGeometry(.5,1,4)
const {plinth,bar,point,pier,gateMin,gateCrown}=enclosure
function spear(a,parent,x,base,top,heavy){
  const height=point-bar
  a.beam(parent,'iron',iron,x,(base+top-height)/2,0,heavy?4:3.4,top-base-height,4)
  a.piece(parent,tip,'iron',heavy?brass:0x5f5a4b,x,top-height*.5,0,10,height,9,0,Math.PI/4)
  a.beam(parent,'iron',heavy?brass:0x565349,x,top-height-2,0,7,5,7)
}
function pillar(a,parent,x,size=41,h=pier){
  const rng=noise(Math.round(x*13+h*7))
  for(let j=0;j<8;j++){
    const dy=(h-18)/8
    const side=size+.95*(rng()-.5)
    a.beam(parent,'stone',stone[Math.floor(rng()*stone.length)],x,(j+.5)*dy,0,side,dy-.45,side,0,(rng()-.5)*.022)
  }
  for(const [y,dh,w] of [[10,21,8],[h-26,8,5],[h-13,13,12],[h-3,7,4]])
    a.beam(parent,'stone',cap,x,y,0,size+w,dh,size+w)
}
// Cull long runs in groups of three bays. Keep the original local coordinates
// and seed so stones, gate hinges and the collision boundary still line up.
function wall(a,run,start,end,firstPillar=true){
  const n=Math.ceil(Math.abs(end-start)/375)
  const bay=(end-start)/n
  let parent=run
  for(let i=0;i<n;i++){
    if(n>3&&firstPillar&&i%3===0)parent=group(run)
    const x=start+i*bay,mid=x+bay/2,w=Math.abs(bay)
    if(i||firstPillar)pillar(a,parent,x)
    a.beam(parent,'stone',stone[2],mid,-5,0,w+1,17,38)
    a.beam(parent,'matte',0x403c35,mid,plinth*.5,0,w,plinth-6,30)
    const rng=noise(Math.round(x*47+w*81))
    for(let row=0;row<4;row++){
      const count=Math.ceil(w/84)+row%2
      let seam=0
      for(let j=1;j<=count;j++){
        const next=j===count?w:(j+(rng()-.5)*.36)*w/count
        a.beam(parent,'stone',stone[Math.floor(rng()*stone.length)],
          x+Math.sign(bay)*(seam+next)*.5,10+row*24,0,next-seam-.45,23.67,34.8+rng())
        seam=next
      }
    }
    a.beam(parent,'stone',cap,mid,plinth-4,0,w,10,40)
    for(const y of [plinth+10,bar-38,bar-13])a.beam(parent,'iron',iron,mid,y,0,w,6,7)
    const count=Math.ceil(w/15)
    for(let j=1;j<count;j++)spear(a,parent,x+j*bay/count,plinth,point,false)
  }
}
export function fortify(a,yard,frame){
  const outer=group(yard)
  outer.name='Perimeter'
  for(let i=1;i<perimeter.length;i++){
    const [u,v]=perimeter[i-1],[x,y]=perimeter[i]
    const z=(y-v)/depth,run=ground(outer,u,v)
    run.rotation.y=-Math.atan2(z,x-u)
    wall(a,run,0,Math.hypot(x-u,z))
  }
  const hinges=[]
  const span=ironEntry.post-26
  for(const s of [-1,1]){
    const end=s*(190+ironEntry.pitch*(s<0?ironEntry.left:ironEntry.right))
    wall(a,frame,s*(ironEntry.post+24),end,false)
    if(s>0)pillar(a,frame,end)
    const x=s*ironEntry.post
    pillar(a,frame,x,51,366)
    a.shade(frame,x,0,150,110)
    const leaf=group(frame,s*span,0,0)
    leaf.name=s<0?'GateLeft':'GateRight'
    hinges.push({leaf,s})
    const crown=t=>gateMin+(gateCrown-gateMin)*Math.sin(t*Math.PI/2)
    for(let i=0;i<10;i++){
      const t=(i+.5)/10,top=crown(t)
      spear(a,leaf,-s*span*t,6,top,true)
      const rise=crown(t+.05)-crown(t-.05)
      a.beam(leaf,'iron',iron,-s*span*t,top-36,0,Math.hypot(span/10,rise)+.3,7,8,0,0,-s*Math.atan2(rise,span/10))
    }
    for(const y of [12,38,121,215])a.beam(leaf,'iron',iron,-s*span/2,y,0,span,7,8)
    for(const y of [38,215])a.beam(leaf,'iron',brass,-s*5,y,0,10,18,11)
    a.beam(leaf,'iron',iron,-s*(span-4),gateCrown/2-13,0,8,gateCrown-38,9)
    a.beam(leaf,'iron',brass,-s*(span-11),121,0,21,21,11)
    a.oval(leaf,'iron',0x574735,-s*(span-10),121,6,4,5,3)
  }
  return hinges
}
