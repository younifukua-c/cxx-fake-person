import * as T from '/three/three.module.js'
import {hearth} from '../core/hearth.js'
import {noise} from './garden-craft.js'
import {group} from './estate-craft.js'
import {surface} from './estate-surfaces.js'

// Each voussoir and facing stone has a recessed bed, a broken arris and
// an almost planar face. UVs continue over the lip at the same scale.
function dressedStone(ring,thickness,rng){
  const xyz=[],uv=[],indices=[]
  const x=ring.reduce((v,p)=>v+p[0],0)/4,y=ring.reduce((v,p)=>v+p[1],0)/4
  const u=rng(),v=rng(),width=154
  const add=(a,b,z)=>{
    xyz.push(a,b,z)
    uv.push(u+(a+.28*z)/width,v+(b-.24*z)/width)
  }
  const edge=[]
  for(let i=0;i<4;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%4]
    const step=Math.hypot(c-a,d-b)
    for(const t of [0,.26,.53,.78]){
      const chip=.25+rng()*.33
      edge.push([a+(c-a)*t+(b-d)*chip/step,b+(d-b)*t+(c-a)*chip/step,.5+rng()*.95])
    }
  }
  const n=edge.length
  for(let k=0;k<3;k++)for(let i=0;i<n;i++){
    const [a,b,r]=edge[i],d=Math.hypot(x-a,y-b)
    const bevel=k===2?r*1.72/d:0
    add(a+(x-a)*bevel,b+(y-b)*bevel,k===0?0:thickness-(k===1?r:rng()*.36))
    const j=k*n+i,next=k*n+(i+1)%n
    if(k<2)indices.push(j,next,next+n,j,next+n,j+n)
    else indices.push(j,next,3*n)
  }
  add(x,y,thickness+.35*rng())
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}

export function stoneSurround(a,wall){
  const {piece,beam,surfaces}=a,{slab,center}=hearth
  const p=group(wall,center,0,0),rng=noise(4105)
  p.name='Fire surround'
  surfaces.quarried=surface('hearthrock',{normal:.84,rough:1.43})
  surfaces.quarried.color.setRGB(3.32,4.28,5.9)
  const colours=[0x996a4e,0xb28c6f,0x947662,0x976853,0xb58a67,0x89705d]
  const stone=(ring,z,d,tint=colours[Math.floor(rng()*colours.length)])=>
    piece(p,dressedStone(ring,d,rng),'quarried',tint,0,0,z,1,1,1)
  const rect=(x,y,w,h,z,d,tint)=>stone([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],z,d,tint)
  beam(p,'matte',0x241913,0,70,2,200,140,6)
  // Refractory bricks darken towards the roof of the actual cavity.
  for(let row=0;row<14;row++){
    for(let left=-58;left<58;){
      const w=Math.min(58-left,left===-58&&row%2?10:22)
      rect(left,8+row*8,w,8,4,7,row>7?0x312321:0x633529)
      left+=w
    }
  }
  const spring=68
  const arc=(i,outer)=>[Math.sin(i)* (outer?72:52),spring+Math.cos(i)*(outer?48:31)]
  // Masonry behind the arch stops at its spring line on both sides.
  for(const s of [-1,1]){
    beam(p,'matte',0x4f3b2d,s*76,74,17,48,135,26)
    for(let j=0;j<4;j++){
      rect(s>0?52:-72,8+j*15,20,15,10,35+rng()*1.4,j%2?0xbd9774:0xb38b68)
    }
    for(let j=0;j<4;j++)rect(s>0?72:-100,8+j*15,28,15,8,28+2*rng())
    const shoulder=y=>72*Math.sqrt(Math.max(0,1-((y-spring)/48)**2))-.6
    for(const [low,high] of [[68,82],[82,95],[95,106],[106,116]]){
      const end=low>=106?53:low>=95?74:100
      const fill=[[shoulder(low),low],[end,low],[end,high],[shoulder(high),high]]
      stone(s>0?fill:fill.reverse().map(([x,y])=>[-x,y]),8,28+2*rng())
      if(end<100)rect(s>0?end:-100,low,100-end,high-low,8,28+2*rng())
    }
    rect(s>0?51:-101,8,50,9,10,37,0x946c4c)
    rect(s>0?49:-76,64,27,6,12,36,0xc3976d)
  }
  beam(p,'matte',0x493327,0,121,17,164,42,25)
  for(let i=0;i<7;i++)rect(-100+200*i/7,116,200/7,25,7,29)
  for(let i=0;i<13;i++){
    const l=(i/13-.5)*Math.PI,r=((i+1)/13-.5)*Math.PI
    const ring=[arc(l,false),arc(r,false),arc(r,true),arc(l,true)]
    if(i===6)for(let k=0;k<4;k++)ring[k][1]+=k<2?-5:6
    stone(ring,8,i===6?43:36+rng()*2,i===6?0xd3b38a:i%3?0xb89170:0xa57c5e)
  }
  // One projecting slab. Its outside edge is also the navigation reference.
  beam(p,'slate',0x806353,0,4,slab.offset,slab.width,8,slab.depth)
  for(let i=0;i<5;i++){
    const w=(slab.width-1)/5
    beam(p,'stone',i%2?0x907362:0x806755,(i-2)*w,7.7,64,w-.4,1.6,46)
  }
  return p
}
