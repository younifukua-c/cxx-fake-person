import * as T from '/three/three.module.js'
import {ground,group} from './estate-craft.js'
import {barnRoof} from './estate-barn-roof.js'
import {hayBarn} from '../core/estate-layout.js'
import {barnCut,barnSwitch,inBarn} from '../core/barn-space.js'
import {barnInterior} from './estate-barn-interior.js'
import {noise} from './garden-craft.js'

const red=[0xa23f31,0xa94230,0x943427,0x9f392c,0xb04835,0xa43d2d,0x993527]
const paint='paintedSiding',ivory=0xe8e0cd,oak=0x795338,iron=0x393434
const leanHeight=367,leanFall=82

// One row of vertical planks. Keep the cut ends parallel to the roof
// by hiding the top of each board just inside the overhanging rake.
function boards(a,b,x0,x1,low,top,z,boardWidth=22){
  const count=Math.ceil((x1-x0)/boardWidth),step=(x1-x0)/count
  const start=Math.abs(Math.round(x0+z+low))
  for(let i=0;i<count;i++){
    const x=x0+(i+.5)*step,h=(typeof top==='function'?top(x):top)-low
    a.beam(b,paint,red[(i+start)%red.length],x,low+h/2,z,step-.32,h,7)
    if(boardWidth>=20&&i&&i%2===0)
      a.beam(b,paint,0x983727,x-step/2,low+h/2,z+4.7,4,h,3)
  }
}

function windowFrame(a,b,x,y,z,w,h){
  const {beam}=a
  beam(b,'wood',0x261b13,x,y,z,w+6,h+6,8)
  const dx=w/3,dy=h/2
  for(let i=-1;i<=1;i++)for(const j of [-1,1])
    beam(b,'bulb',j>0?0xb4804a:0x83512b,x+i*dx,y+j*dy/2,z+4,dx-4,dy-4,3)
  for(const k of [-1,1]){
    beam(b,paint,ivory,x+k*w/2,y,z+9,8,h+8,10)
    beam(b,paint,ivory,x,y+k*h/2,z+9,w+15,8,k<0?20:11)
  }
}

function wing(a,b){
  const {width,length,bay,setback}=hayBarn
  const root=group(b,width/2,0,-setback),d=length-setback
  const roofY=x=>leanHeight-leanFall*x/bay
  boards(a,root,0,bay,24,roofY,0)
  boards(a,root,0,bay,24,roofY,-d)
  a.beam(root,'stone',0x897463,bay/2,9,-d/2,bay,34,d+5)
  a.beam(root,paint,ivory,bay,147,0,13,272,15)
  windowFrame(a,root,bay/2,152,7,100,115)
  const side=group(root,bay,0,-d)
  side.rotation.y=Math.PI/2
  boards(a,side,-d,0,24,leanHeight-leanFall,0)
  for(const u of [.28,.72])windowFrame(a,side,-d*u,150,7,105,106)
  for(const k of [0,-d])a.beam(side,paint,ivory,k,140,0,12,269,15)
}

function shell(a,base,b){
  const {length,width,opening,eaves,rise,clearance}=hayBarn
  const half=width/2
  const pitch=x=>eaves+rise*(1-Math.abs(x)/half)-8
  const {beam}=a
  beam(base,'wood',0x513824,0,-10,-length/2,width,17,length)
  boards(a,base,-half,half,0,pitch,-length)
  for(const k of [-1,1]){
    const parent=k<0?base:b
    const wall=group(parent,half*k,0,0)
    wall.rotation.y=k*Math.PI/2
    const [u,v]=k>0?[0,length]:[-length,0]
    const edge=opening/2
    boards(a,wall,u,v,27,eaves-9,0)
    beam(wall,'stone',0x8b7a66,k*length/2,11,0,length,36,23)
    beam(wall,'wood',oak,k*length/2,eaves-20,0,length,16,19)
    for(let j=0;j<=8;j++){
      const z=-j*length/8
      beam(parent,'wood',oak,k*(half-11),eaves/2,z,18,eaves,18)
      beam(parent,'wood',oak,k*(half-5),eaves-23,z,58,13,9,0,0,-k*Math.atan2(rise,half))
      if(k>0)beam(b,'wood',oak,0,eaves-20,z,width,17,15)
    }
    const [left,right]=k>0?[edge,half]:[-half,-edge]
    boards(a,b,left,right,26,clearance+9,0)
    for(let j=0;j<4;j++)beam(b,'stone',0x90806a,left+(right-left)*(j+.5)/4,10,0,(right-left)/4,34,23)
    beam(b,paint,ivory,k*(half-2),eaves/2,0,16,eaves-17,18)
    beam(b,paint,0xbcb19a,k*(edge+7),clearance/2,0,14,clearance,17)
    beam(b,'wood',0x5b3e28,k*(edge+7.5),clearance/2,-19,15,clearance,23)
    // Unlike the cutaway front wall, these switch posts remain in view.
    const {offset,z,depth,height}=barnSwitch
    const x=k*offset
    beam(base,'stone',0x8b7b67,x,7,z,24,18,depth+5)
    beam(base,'wood',oak,x,height/2+14,z,19,height+3,depth)
    for(const y of [19,height+12]){
      beam(base,'iron',iron,x,y,z,20,5,depth+1)
      a.rod(base,'iron',0x8b7970,[x,y,z+depth/2],[x,y,z+depth/2+1.5],1.35)
    }
    beam(base,'wood',0x98714f,x,height+16,z,19,1.5,depth)
    const [start,end]=k>0?[98,half]:[-half,-98]
    boards(a,b,start,end,clearance+8,pitch,0)
    beam(b,paint,0x7b3124,k*half/2,clearance+47,8,half,12,10)
  }
  boards(a,b,-98,98,clearance+8,407,0)
  boards(a,b,-98,98,603,pitch,0)
  beam(b,'wood',oak,0,clearance+9,-3,opening,18,24)
  wing(a,b)
}

function cross(a,b,x,y,z,w,h){
  const angle=Math.atan2(h,w),length=Math.hypot(w,h)
  for(const k of [-1,1]){
    a.beam(b,paint,ivory,x,y,z+k*.55,length,11,4,0,0,k*angle)
    for(const end of [-1,1]){
      const u=x+end*(w/2-5),v=y+k*end*(h/2-5)
      a.rod(b,'iron',iron,[u,v,z+1],[u,v,z+4],2.8)
    }
  }
}

// Each leaf carries its own hangers and rollers. The track belongs to
// the cutaway, but the leaves stay visible until the sill is crossed.
function cartDoors(a,base,track){
  const {opening,clearance,width}=hayBarn
  const {beam,rod}=a
  const w=opening/2+6,h=clearance-4
  const leaves=[]
  for(const k of [-1,1]){
    const b=group(base)
    b.name=k<0?'West sliding door':'East sliding door'
    const x=k*(opening/2+w/2+2),grip=x-k*(w/2-22)
    // Keep the lower sash in the cut. From the loft you can still see
    // somebody shut the doors, without a 3 m slab hiding their hands.
    const sill=group(base)
    sill.name=k<0?'West sliding sill':'East sliding sill'
    sill.visible=false
    leaves.push({b,k,sill})
    boards(a,sill,x-w/2,x+w/2,5,39,18,16)
    beam(sill,paint,ivory,x,11,24,w,12,7)
    beam(sill,'wood',oak,x,40,18,w,3,11)
    for(const end of [-1,1])beam(sill,paint,ivory,x+end*(w/2-6),22,24,12,34,7)
    boards(a,b,x-w/2,x+w/2,5,h+5,18,16)
    for(const s of [-1,1]){
      beam(b,paint,ivory,x+s*(w/2-6),h/2+5,24,12,h,7)
      cross(a,b,x,5+h/2+s*h/4,25,w-23,h/2-17)
      const hanger=x+s*w*.32
      beam(b,'iron',iron,hanger,h+1,31,9,49,5)
      rod(b,'iron',iron,[hanger,h+24,16],[hanger,h+24,34],17)
      rod(b,'brass',0x886942,[hanger,h+24,34],[hanger,h+24,38],6)
      rod(b,'iron',iron,[grip,145+s*16,21],[grip,145+s*16,34],4)
    }
    for(const y of [11,5+h/2,h-1])beam(b,paint,ivory,x,y,24,w-8,13,8)
    rod(b,'iron',iron,[grip,129,34],[grip,161,34],4)
    beam(b,'iron',iron,x,7,29,36,12,5)
  }
  beam(track,paint,0x74291e,0,clearance+20,8,width-34,25,10)
  beam(track,'iron',iron,0,clearance+13,21,width-57,5,14)
  beam(track,paint,0xb44933,0,clearance+41,24,width-34,7,52,.2)
  beam(track,'iron',0x645446,0,clearance+35,50,width-29,6,4)
  return (fraction,inside)=>{
    const slide=(1-T.MathUtils.clamp(fraction,0,1))*(opening/2+2)
    for(const {b,k,sill} of leaves){
      b.position.x=sill.position.x=-k*slide
      b.visible=!inside
      sill.visible=inside
    }
  }
}

function hayDoor(a,b){
  const {beam,rod}=a
  const top=hayBarn.eaves+hayBarn.rise
  boards(a,b,-98,98,407,603,-12,17)
  windowFrame(a,b,0,560,-6,166,73)
  for(const k of [-1,1]){
    beam(b,paint,ivory,k*97,504,4,12,210,17)
    beam(b,paint,ivory,0,504+k*103,4,213,12,17)
    beam(b,'iron',iron,k*70,433,0,39,7,5)
    beam(b,'iron',iron,k*36,661,5,7,70,8)
  }
  cross(a,b,0,463,0,179,104)
  beam(b,paint,0x5e231f,0,519,1,181,9,9)
  beam(b,'wood',0x32251e,0,661,6,68,70,8)
  for(let i=-2;i<=2;i++)beam(b,paint,0x973424,0,661+i*13,12,68,6,16,.55)
  beam(b,paint,0x873021,0,top-24,45,22,23,129)
  beam(b,'iron',iron,0,top-23,100,24,26,10)
  rod(b,'iron',iron,[0,top-34,92],[0,top-59,92],5)
  rod(b,'iron',iron,[-5,top-61,92],[5,top-61,92],22)
  rod(b,'wood',0xb79253,[0,top-62,103],[0,top-155,103],3)
  const hook=new T.TorusGeometry(8,2,5,16,Math.PI*1.62)
  a.piece(b,hook,'iron',iron,0,top-163,103,1,1,1,0,.23,Math.PI/2)
}

function apron(a,b){
  const rng=noise(4187)
  for(let i=0;i<86;i++)
    a.beam(b,'straw',0xcaa566,-281+rng()*189-95,3+rng()*2,78+rng()*138-58,9+rng()*18,.8,1,0,rng()*3)
}

export function buildBarn(a,yard){
  const {x,y,length,width,yaw=0,clearance,opening}=hayBarn
  const b=ground(yard,x,y)
  b.name='Hayloft'
  b.rotation.y=yaw
  a.shade(b,0,-length*.42,width*1.35,length*1.35)
  const cover=group(b)
  cover.name='Barn cutaway'
  shell(a,b,cover)
  const slide=cartDoors(a,b,cover)
  hayDoor(a,cover)
  barnRoof(a,cover,leanHeight,leanFall)
  apron(a,b)
  const fill=barnInterior(a,b)
  // Keep both fixtures out of the full cart envelope, including the
  // bottom rim of the porch lamp and the chain inside the timber frame.
  a.rod(cover,'iron',iron,[0,clearance+52,4],[0,clearance+52,75],5)
  // The lantern hangs above a loaded cart. Keep the sill well inside the
  // attenuation radius, even when the doorway is seen across the meadow.
  const lampIndex=b.children.length
  const lantern=a.lamp(b,0,clearance+20,75,1.04)
  const fixture=b.children[lampIndex]
  lantern.distance=clearance*2.14
  const bracket=-opening/2-27
  a.beam(b,'wood',0x694531,-305,clearance+16,-190,218,14,13)
  a.beam(b,'wood',oak,-352,clearance-27,-190,125,11,11,0,0,.71)
  a.rod(b,'iron',iron,[bracket,clearance+16,-190],[bracket,294,-190],3)
  a.lamp(b,bracket,265,-190,.8)
  return (player,open=0,loftHeight=0,supplies={},eyes=false)=>{
    const here=player?.zone==='yard'
    const occupied=here&&(loftHeight>0||barnCut(player.x,player.y))
    const cut=!eyes&&occupied
    cover.visible=!cut
    fixture.visible=!cut
    slide(open,!eyes&&here&&inBarn(player.x,player.y))
    fill(supplies,occupied||open>0,occupied,eyes)
  }
}
