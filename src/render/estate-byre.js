import * as T from '/three/three.module.js'
import {byre} from '../core/estate-layout.js'
import {group,ground} from './estate-craft.js'
import {livestock} from './estate-animals.js'
import {noise} from './garden-craft.js'

const side=265,back=-265,front=145,post=-42
const zinc=0x828f93,dark=0x4f4b44,oak=0x866043

// Leave the centre of the animal yard at its original level. The cow's
// muzzle, hooves and the feed and water targets share this surface.
function bedding(a,p){
  const rng=noise(457),geo=new T.PlaneGeometry(590,467,46,36)
  geo.rotateX(-Math.PI/2).translate(0,0,-60)
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i)
    const rim=Math.max(Math.abs(x)-264,Math.abs(z+60)-204)
    const old=T.MathUtils.smoothstep(Math.max(Math.abs(x)-202,Math.abs(z)-127),0,17)
    const y=-2+old*(3.8+1.7*rng())-.42*Math.max(0,rim-7*rng())
    position.setY(i,y)
    uv.setXY(i,x/175,z/175)
  }
  geo.computeVertexNormals()
  a.piece(p,geo,'earth',0xcbb38a,0,0,0,1,1,1)
  a.shade(p,0,-195,678,353,4)
  for(let i=0;i<140;i++){
    const z=rng()*372-240,x=rng()*150-248
    if(x>-196&&z>-130)continue
    a.beam(p,'straw',i%3?0xb59c67:0xd9be83,x,4+rng(),z,8+rng()*23,.7,1,0,rng()*3)
  }
}

// The shade roof sits over the rear bays. The open front rail and the
// feed wicket are entirely in front of the drip line.
export function shelter(a,p){
  const {beam,rod}=a
  for(const k of [-1,1]){
    const x=k*side
    for(const [z,h] of [[back,285],[post,238]]){
      beam(p,'stone',0x918274,x,11,z,30,31,30)
      beam(p,'wood',oak,x,h/2+11,z,17,h-18,17)
      for(const y of [29,h-17]){
        beam(p,'iron',dark,x,y,z,20,9,20)
        rod(p,'iron',zinc,[x,y,z+10],[x,y,z+13],3)
      }
    }
    beam(p,'wood',0x684932,x-k*35,197,post,14,111,11,0,0,k*.75)
    beam(p,'wood',0x906847,x,210,post-38,13,117,11,-.8)
    for(let i=0;i<11;i++){
      const h=i<7?164:108
      beam(p,'paintedSiding',i%4?0x8c4434:0x9b4a35,x,h/2+6,back+18+i*19,8,h,18.5)
    }
    beam(p,'wood',oak,x,164,back+74,14,12,148)
  }
  for(let i=0;i<29;i++){
    const x=(i-14)*18
    beam(p,'paintedSiding',i%3?0x8c3d30:0xa14d37,x,105,back,17.7,208,10)
    if(i%4===0)beam(p,'wood',0x795334,x,139,back+10,13,278,12)
  }
  for(const y of [27,161,210,262])beam(p,'wood',oak,0,y,back+8,side*2,12,15)
  beam(p,'wood',oak,0,229,post,552,20,17)
  const roof=group(p,0,304,-294)
  roof.rotation.x=Math.atan2(54,282)
  const span=Math.hypot(54,282),w=574
  for(let i=-4;i<=4;i++)
    beam(roof,'wood',oak,i*66,-11,span/2,13,17,span-8)
  for(let i=0;i<12;i++){
    const x=w*((i+.5)/12-.5)
    const color=[0x8d9591,0x939fa0,0x9ca3a1,0x8e9b9e,0x7a8584][i%5]
    beam(roof,'iron',color,x,0,span/2,w/12,5,span)
    beam(roof,'iron',0x596464,x-w/24,3,span/2,3,5,span)
    for(const z of [11,span-13])rod(roof,'iron',dark,[x,2,z],[x,5,z],3.5)
  }
  for(const x of [-284,284])beam(roof,'paintedSiding',0xc8b79b,x,-7,span/2,9,20,span+4)
  beam(roof,'paintedSiding',0xc4b498,0,-8,span-4,w,15,9)
  rod(p,'iron',dark,[-281,241,-7],[281,241,-7],11)
  rod(p,'iron',zinc,[272,241,-7],[272,214,-29],9)
  rod(p,'iron',dark,[-215,228,0],[-215,228,-40],6)
  a.lamp(p,-215,197,0,.86)
}

function feedRack(a,p){
  const {beam,rod}=a
  const basket=group(p,-225,5,-149)
  basket.rotation.y=Math.PI/2
  beam(basket,'wood',0x937048,0,37,0,138,8,50)
  for(const k of [-1,1]){
    beam(basket,'wood',0x684933,k*64,54,-21,11,110,11)
    beam(basket,'wood',0x956d4b,0,47,k*21,141,22,7)
    beam(basket,'wood',0x694a32,k*64,77,10,8,65,60)
    beam(basket,'wood',oak,0,107,k*31+11,142,9,10)
  }
  for(let i=-4;i<=4;i++)rod(basket,'iron',dark,[i*13,54,23],[i*13,108,41],4)
}

export function frontRails(a,p,leaf=p,latch=leaf){
  const {beam,rod}=a
  for(const k of [-1,1]){
    beam(p,'wood',oak,k*side,61,front,14,127,14)
    for(const h of [29,72,109])beam(p,'wood',0xa78867,k*side,h,(post+front)/2,7,10,front-post)
  }
  for(const x of [-138,-6,128])beam(p,'wood',oak,x,52,front,12,112,12)
  for(const h of [27,71,98]){
    beam(p,'wood',0xb08b60,-201,h,front+4,128,8,8)
    if(h>27)beam(p,'wood',0xa58157,130,h,front+4,272,8,8)
  }
  // The poultry drinker is serviced through the lower rail.
  beam(p,'wood',oak,130,7,front+4,272,7,7)
  for(const h of [20,36,52])rod(p,'iron',dark,[-6,h,front+4],[265,h,front+4],1.3)
  for(let x=8;x<260;x+=16)rod(p,'iron',dark,[x,8,front+4],[x,71,front+4],.96)
  // A hinged section above the feed pile faces the actual service spot.
  const pin=-133,axis=front+7
  for(const h of [23,79]){
    beam(leaf,'wood',0xb1976d,-72,h,front,117,9,8)
    beam(leaf,'iron',dark,-121,h,front+6,39,7,4)
    rod(p,'iron',dark,[pin,h-7,axis],[pin,h+7,axis],5)
  }
  for(const x of [-125,-19])beam(leaf,'wood',oak,x,51,front-3,9,66,8)
  beam(leaf,'wood',0x927458,-72,51,front-5,119,8,6,0,0,.46)
  beam(latch,'iron',dark,-14,80,front+6,29,6,5)
  return [pin,0,axis]
}

export function pen(a,yard){
  const paddock=ground(yard,byre.x,byre.y)
  paddock.name='Paddock'
  paddock.rotation.y=byre.yaw
  bedding(a,paddock)
  shelter(a,paddock)
  feedRack(a,paddock)
  frontRails(a,paddock)
  return livestock(a,paddock)
}
