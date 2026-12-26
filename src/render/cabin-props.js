import * as T from '/three/three.module.js'
import {joint,oval,seam} from './sculpt.js'
import {block,finish,turned,ring,contact} from './interior-craft.js'
import {desk,goods} from '../core/cabin.js'

export const iron=finish('steel',0x50443c),brass=finish('brass',0xe0a359)
export const dark=finish('oak',0x512917),honey=finish('oak',0xad6135),oak=finish('oak',0x894526)
const sides=[-1,1]
const glow=new T.MeshBasicMaterial({color:0xffefae})
let haloMap
export function halo(root,x,y,z,size,color,strength){
  if(!haloMap){
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    const c=canvas.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
    for(const [t,a] of [[0,1],[.14,.64],[.4,.21],[.72,.055],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
    haloMap=new T.CanvasTexture(canvas)
  }
  const o=new T.Sprite(new T.SpriteMaterial({map:haloMap,color,opacity:strength,blending:T.AdditiveBlending,depthWrite:false}))
  o.position.set(x,y,z);o.scale.set(size,size,1);root.add(o)
  return o
}
export function bulb(root,x,y,z,color,intensity,distance){
  const light=new T.PointLight(color,intensity,distance,2)
  light.position.set(x,y,z);root.add(light)
  return light
}
function lantern(g){
  turned(g,iron,0,0,0,[[0,0],[62,0],[67,7],[66,17],[53,24],[54,31],[48,39],[0,41]])
  turned(g,glow,0,39,0,[[29,0],[44,15],[45,50],[32,92],[23,98]])
  turned(g,iron,0,130,0,[[0,0],[59,0],[58,8],[46,11],[34,23],[29,39],[34,43],[31,50],[0,51]])
  for(const y of [14,37,137,163])ring(g,brass,0,y,0,y===14?66:y===163?30:54,3)
  for(const sign of sides){
    seam(g,brass,6,[[0,21,sign*50],[0,47,sign*64],[0,131,sign*59],[0,151,sign*36]])
    seam(g,iron,3,[[0,34,sign*40],[42,64,sign*21],[42,96,-sign*17],[0,133,-sign*44]])
  }
  seam(g,brass,4,[[0,135,-59],[0,214,-63],[0,242,-31],[0,242,31],[0,214,63],[0,135,59]])
  block(g,dark,0,242,0,15,15,72,6)
  halo(g,0,80,0,420,0xff9319,.67)
  bulb(g,0,98,0,0xff9832,129000,890)
}
function luggage(g,kit){
  const w=kit?216:268,h=kit?135:168,d=kit?109:133
  const leather=finish(kit?'glaze':'hide',kit?0x326d60:0x9b4422)
  block(g,leather,0,h/2,0,w,h,d,16)
  block(g,kit?brass:dark,0,h*.74,0,w+4,8,d+4,4)
  for(const s of sides){
    const x=s*(w/2-41)
    if(!kit)block(g,dark,x,h/2,0,24,h+4,d+6,6)
    for(const t of sides){
      block(g,brass,x,.7*h,t*(d/2+4),19,23,7,2)
      for(const y of [12,h-12])block(g,brass,s*(w/2-14),y,t*(d/2-4),28,23,13,5)
      if(kit)for(const k of [0,1])block(g,0xffedc6,0,h*.4,t*(d/2+1),k?18:60,k?60:18,5)
    }
  }
  seam(g,brass,6,[[-49,h,0],[-44,h+38,0],[0,h+43,0],[44,h+38,0],[49,h,0]])
  block(g,dark,0,h+43,0,78,15,15,7)
  g.rotation.y=Math.PI/2
}
export function luggageSet(scene){
  return new Map(goods.map(item=>{
    const model=joint(scene)
    if(item.id==='lamp')lantern(model)
    else luggage(joint(model),item.id==='kit')
    contact(model,0,0,0,136,175)
    return [item.id,model]
  }))
}
export function book(root,x,y,z,angle,mat,w=190,d=260,h=43){
  const g=joint(root,x,y,z)
  g.rotation.y=angle
  block(g,0xd4b186,0,h/2,0,w-13,h-5,d-15)
  for(const k of [3,h-3])block(g,mat,0,k,0,w,6,d,2)
  block(g,mat,0,h/2,d/2-7,w,h,16,7)
  for(const s of sides)block(g,brass,s*w*.36,h/2,d/2,7,h,3)
}
export function writingDesk(scene,map,inlay){
  const {x,z,w,d,h}=desk
  const g=joint(scene,x,0,z)
  contact(g,0,5,0,w*.84,d*1.02)
  for(const s of sides)for(const t of sides){
    const a=s*(w/2-95),b=t*(d/2-85)
    contact(g,a,6,b,130,130)
    turned(g,oak,a,0,b,[[0,0],[40,0],[44,21],[33,31],[30,66],[39,75],[42,99],[33,115],[35,267],[47,308],[39,324],[47,336],[42,368],[0,368]])
    ring(g,brass,a,80,b,42,3)
    block(g,dark,a,406,b,95,144,95,6)
    block(g,oak,a,364,b,107,24,107,4)
  }
  block(g,dark,0,h-107,0,w-125,116,d-108,6)
  for(const s of sides)for(let i=-1;i<2;i++){
    block(g,oak,i*413,h-105,s*(d/2-54),398,93,22,5)
    oval(g,brass,i*413,h-100,s*(d/2-31),18,14,14)
  }
  block(g,oak,0,h-52,0,w,28,d,8)
  block(g,oak,0,h-20,0,w+12,40,d+5,8)
  const slab=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map:inlay,roughness:.81}))
  slab.rotation.x=-Math.PI/2;slab.position.y=h+1;slab.receiveShadow=true
  g.add(slab)
  const top=joint(g,0,h,0)
  const scroll=joint(top,80,6,24)
  contact(top,80,2,24,598,382)
  scroll.rotation.y=-.17
  block(scroll,0xd7b37a,0,0,0,623,6,380)
  const chart=new T.Mesh(new T.PlaneGeometry(592,347),new T.MeshStandardMaterial({map,color:0xffeed5,roughness:1}))
  chart.receiveShadow=true
  chart.rotation.x=-Math.PI/2;chart.position.y=4;scroll.add(chart)
  for(const s of sides)turned(scroll,0xd7b882,302*s,15,0,[[19,-195],[19,195]]).rotation.x=Math.PI/2
  const wine=finish('hide',0x7f2420)
  book(top,536,0,-122,.14,dark)
  book(top,554,44,-126,.27,wine,174,230,37)
  book(top,-468,0,161,-.18,finish('hide',0x20433d),231,185)
  const lamp=joint(top,-515,0,-142)
  turned(lamp,brass,0,0,0,[[0,0],[95,0],[98,6],[92,17],[63,21],[52,37],[18,43],[10,75],[9,232],[0,241]])
  contact(lamp,0,1,0,164,164)
  seam(lamp,brass,6,[[-124,247,0],[-98,198,0],[0,180,0],[98,198,0],[124,247,0]])
  const glass=new T.MeshStandardMaterial({color:0x1a6654,emissive:0x11462a,roughness:.21})
  block(lamp,glass,0,258,0,242,100,139,45)
  block(lamp,glow,0,216,0,218,17,122,8)
  for(const s of sides)oval(lamp,brass,s*124,250,0,12,12,12)
  seam(lamp,brass,2,[[88,238,21],[88,136,21]])
  oval(lamp,brass,88,135,21,6,9,6)
  halo(lamp,0,193,35,451,0xffb643,.38)
  bulb(lamp,40,176,39,0xffb75e,112000,900)
}
