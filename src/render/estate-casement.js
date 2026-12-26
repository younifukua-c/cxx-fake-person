import * as T from '/three/three.module.js'
import {blade} from './estate-ivy.js'
import {group} from './estate-craft.js'
import {hangCurtains} from './hearth-curtains.js'
import {fitWindow} from './window-motion.js'
import {doubleHung} from './window-sash.js'
import {homeWindows} from '../core/home-windows.js'

const sides=[-1,1],brass=0xb48249
export const ivory=0xe8dfc4,green=0x355646
export const {low:sill,high:lintel}=homeWindows.loungeWindow

export function casement(a,p,board,window,rng){
  const {x,width,count}=window
  const {beam,rod,piece,glow}=a
  const h=lintel-sill,mid=(sill+lintel)/2
  for(const s of sides){
    const edge=x+s*width/2
    board(ivory,edge,mid,10,8,h+8,28)
    board(0xf7efd6,edge+s*4,mid,24,3,h+12,3)
    board(ivory,x,mid+s*h/2,13,width+19,8,25)
    board(0xf7efd6,x,mid+s*(h/2+5),17,width+26,3,27)
    // Paired working shutters with louvres, centre rail and strap hinges.
    const w=count===2?44:width*.39,cx=edge+s*(14+w/2)
    for(const t of sides)board(green,cx+t*(w-5)/2,mid,24,5,h,5)
    for(const y of [sill+3,mid,lintel-3])board(0x2d4b3c,cx,y,24,w-8,6,5)
    const slats=Math.floor((h/2-10)/5)
    for(let i=0;i<2;i++)for(let j=0;j<slats;j++){
      board(j%3?green:0x426750,cx,sill+8+i*h/2+j*5,23.5,w-9,5.6,2.5,-.49)
    }
    for(const y of [sill+10,lintel-10]){
      const pin=edge+s*10
      rod(p,'iron',0x302c27,[pin,y-5,26],[pin,y+5,26],3)
      beam(p,'iron',0x36352c,pin+s*8,y,27,17,3,2)
      for(const k of [5,14])rod(p,'iron',brass,[pin+s*k,y,28],[pin+s*k,y,29],1.5)
    }
  }
  const bay=width/count
  if(count===2)board(ivory,x,mid,12,8,h,22)
  const lower=doubleHung(a,p,window)
  const inside=group(p,x,0,0)
  inside.rotation.y=Math.PI
  const curtain=hangCurtains(a,inside,0,lintel+13,width,sill)
  const section=sillSection(a,p,window)
  fitWindow(a,p,window,lower,curtain,null,section)
  if(count===2){
    const left=x-bay/2
    rod(p,'iron',brass,[left,sill,-8],[left,sill+30,-8],4)
    piece(p,new T.CylinderGeometry(10,16,17,16),'bulb',0xffda96,left,sill+26,-8,1,1,1)
    glow(p,left,sill+25,17,141,0xff9d3f,.47)
  }
  glow(p,x,mid,19,width*1.9,0xffa65c,.18)
  if(count===1)flowerBox(a,p,board,x,width,rng)
}

// Keep just the near-wall cross section in the cutaway. The sliding
// rail and linen ends are clipped with the wall, leaving the room readable.
function sillSection(a,front,{id,x,width}){
  const lodge=a.scene.getObjectByName('Lodge')
  if(!lodge)return
  const groupOnWall=group(lodge)
  groupOnWall.name=id+' section'
  groupOnWall.position.copy(front.position)
  groupOnWall.quaternion.copy(front.quaternion)
  const {beam}=a
  beam(groupOnWall,'wood',0x68402a,x,sill/2,0,width+15,sill,10)
  beam(groupOnWall,'wood',0xa8734b,x,sill,0,width+24,5,24)
  const rail=group(groupOnWall,x,sill+5,-1)
  beam(rail,'wood',0x8c603b,0,0,0,width,5,9)
  const fabric=group(groupOnWall,x,sill+5,-11)
  beam(fabric,'linen',0xb27347,0,0,0,width,6,5)
  return (raised,drawn)=>{
    groupOnWall.visible=!front.visible
    rail.visible=raised<.2
    fabric.visible=drawn<.95
    fabric.scale.x=Math.max(.01,1-drawn)
  }
}

function flowerBox(a,p,board,x,w,rng){
  const {beam,rod,piece}=a
  for(const k of sides){
    beam(p,'iron',0x332e27,x+k*w*.37,52,35,5,4,36)
    rod(p,'iron',0x473e32,[x+k*w*.37,40,22],[x+k*w*.37,51,45],3)
    board(green,x+k*w/2,62,39,4,18,26)
  }
  board(green,x,62,51,w,18,4)
  board(0x536c4b,x,71,52,w+6,3,6)
  beam(p,'earth',0x62412c,x,67,39,w-4,4,21)
  const leaf=blade(),bloom=new T.SphereGeometry(1,6,4)
  for(let i=0;i<17;i++){
    const u=x+(i/16-.5)*(w-8),z=32+13*rng(),y=72+11*rng()
    rod(p,'foliage',0x4b622b,[u,66,z],[u,y+6,z],1.4)
    for(let j=0;j<9;j++){
      const r=j*2.4+u,dy=j%3===0?-3:3
      piece(p,leaf,'foliage',[0x62803c,0x344b29,0x839847][j%3],
        u+Math.sin(r)*5,y-5+dy,z+Math.cos(r)*6,6,10,8,1.5+rng()-.53,r)
    }
    if(i%4===1)continue
    const color=[0xdf5635,0xf5c286,0xf5b473,0xc63832][i%4]
    for(let j=0;j<8;j++){
      const r=2.4*j
      piece(p,bloom,'matte',color,u+Math.sin(r)*3,y+5+rng()*2,z+Math.cos(r)*3,2.9,1.15,2.1,-.51,r,.35)
    }
  }
}

export function dormer(a,p,board){
  const x=164,z=-35
  const {beam}=a
  beam(p,'matte',0x261f1c,x,308,-117,103,71,153)
  for(const s of sides){
    for(let i=0;i<5;i++)
      beam(p,'clapboard',0x7d8b86,x+s*51,288+i*13.2,-118,4,13.4,172)
    board(ivory,x+s*47,312,z,12,73,15)
    board(0xc0ae8f,x,313+s*30,z,103,7,17)
    board(ivory,x+s*14,313,z,2.5,54,5)
    board(ivory,x+s*41,313,z,4,54,8)
  }
  // Close the ends of the little roof down to the intersecting slate.
  const g=new T.Shape()
  g.moveTo(-57,343);g.lineTo(57,343);g.lineTo(0,380);g.closePath()
  const ridge=new T.ExtrudeGeometry(g,{depth:172,bevelEnabled:false})
  const uv=ridge.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/196,uv.getY(i)/134)
  a.piece(p,ridge,'clapboard',0x839699,x,0,-209,1,1,1)
  beam(p,'casement',0x93a2ac,x,313,z-4,82,54,1)
  board(ivory,x,313,z+1,86,3,6)
  board(0xe7d7b7,x,281,z+1,109,6,21)
  board(0x564f43,x,276,z,109,5,13)
}
