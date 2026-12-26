import * as T from '/three/three.module.js'
import {ground,group} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {center,bedIndex,groundHeight} from './garden-earth.js'

// Use the same field coordinates as hand cultivation. Bend entire furrows,
// including the sprouts and their contact points, around the grass bank.
const {sin,cos,PI}=Math
const {smoothstep,clamp}=T.MathUtils
const scaleX=142,scaleZ=150
const bend=x=>7*sin(.021*x)+4*cos(.047*x+.5)
const cropSites=Array.from({length:12},(_,i)=>{
  const [u,v]=center(i),x=u*scaleX+sin(i*4.7)*7,z=v*scaleZ
  return {x,z:z+bend(x)+cos(1+i*2.1)*6}
})
function soilAt(x,z,beds){
  const row=z-bend(x),index=bedIndex(x/scaleX,row/scaleZ)
  const d=row-clamp(Math.round(row/108),-1,1)*108
  const bank=1-smoothstep(Math.abs(d),10,49)
  const lip=Math.max(Math.abs(x)+sin(z*.086)*7-208,Math.abs(row)+cos(x*.119)*5-145)
  const edge=1-smoothstep(lip+.000009*x*x*Math.abs(row),0,47)
  const lumps=1.7*sin(x*.108+z*.045)+1.1*sin(z*.23-x*.14)+.64*cos(x*.37+z*.24)
  const root=cropSites[index],bed=beds?.[index]
  const dug=bed?groundHeight(bed,(x-root.x)/scaleX,(z-root.z)/scaleZ):0
  return -5+edge*(12+bank*(11+2.5*sin(.025*x+.021*z))+lumps+dug*72)
}

function furrows(a,garden){
  const geo=new T.PlaneGeometry(562,432,72,56).rotateX(-PI/2)
  const {position:p,uv}=geo.attributes
  const color=new T.BufferAttribute(new Float32Array(p.count*3),3)
  geo.setAttribute('color',color)
  const mat=a.surfaces.earth.clone()
  mat.vertexColors=true
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='Furrows'
  garden.add(mesh)
  const damp=new Float32Array(p.count),slots=new Int8Array(p.count)
  const states=new Int16Array(12).fill(-1)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    uv.setXY(i,x/148,-z/148)
    const index=slots[i]=bedIndex(x/scaleX,(z-bend(x))/scaleZ),root=cropSites[index]
    if(root)damp[i]=1-smoothstep(Math.hypot(x-root.x,z-root.z),11,49)
  }
  return beds=>{
    let dirty=false
    for(let j=0;j<states.length;j++){
      const b=beds?.[j]
      const state=Math.floor((b?.moisture||0)/10)+(b?.tilled?16:0)+(b?.buried?32:0)
      if(states[j]!==state){states[j]=state;dirty=true}
    }
    if(!dirty)return
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=soilAt(x,z,beds)
      p.setY(i,y)
      const state=slots[i]<0?0:states[slots[i]]
      const tint=(.72+.26*smoothstep(y,3,24))*(1-damp[i]*((state&15)*.039+((state&16)?.12:0)))
      color.setXYZ(i,tint,tint*.88,tint*.69)
    }
    p.needsUpdate=color.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    geo.computeBoundingBox()
  }
}

function margins(a,g,leaf){
  const rng=noise(6648),clod=new T.DodecahedronGeometry(1)
  for(let j=0;j<160;j++){
    const along=j%2,side=rng()<.5?1:-1
    const x=along?rng()*454-227:side*(216+rng()*29)
    const z=bend(x)+(along?side*(151+rng()*29):rng()*315-157)
    const y=soilAt(x,z),size=2+rng()*5
    a.piece(g,clod,j%9?'earth':'stone',j%9?0xb49b7c:0xb4ab89,x,y-.9,z,
      size,size*.72,size*.83,rng(),rng()*5)
    if(j%5===0&&y<9){
      for(let k=0;k<7;k++){
        const h=8+rng()*13
        a.piece(g,leaf,'leaf',k%3?0x9a9954:0xb7a978,x,y-.8,z,h*.43,h,h,-rng(),k*2.4)
      }
    }
  }
  // A worn retaining log runs only along the low end. The foot of the
  // other two furrows reaches the lawn without a rigid planter border.
  a.rod(g,'bark',0xaa8865,[-215,7,151],[-68,10,171],15)
  a.rod(g,'bark',0x9d7957,[-67,9,170],[3,6,163],13)
  for(const [x,z] of [[-196,164],[-83,177],[-17,175]]){
    a.rod(g,'wood',0xaa8152,[x,0,z],[x-2,28,z+1],7)
  }
  const posts=[[-213,-144,-217,145],[-18,-151,-14,152],[207,-159,212,138]]
  for(const [x,z,top,h] of posts){
    a.rod(g,'bark',0xb69970,[x,-2,z],[top,h,z-3],8)
    for(const y of [65,114]){
      const u=x+(top-x)*y/h
      for(let j=0;j<3;j++)a.rod(g,'straw',0xad915e,[u,y+j*2,z-2],[u,y+2+j*2,z-2],11)
    }
  }
  a.rod(g,'wood',0xb6915d,[-229,118,-142],[222,118,-154],6)
  for(let j=1;j<posts.length;j++){
    const [x,z]=posts[j-1],[u,v]=posts[j],mid=[(x+u)/2,58,(z+v)/2]
    a.rod(g,'straw',0xd1b37f,[x,68,z],mid,1.6)
    a.rod(g,'straw',0xd1b37f,mid,[u,68,v],1.6)
  }
  a.rod(g,'iron',0x695644,[-216,137,-146],[-216,137,-117],4)
  a.lamp(g,-216,116,-117,.59)
}

// The pale inner leaves wrap back over the heart, while mature outer
// blades spread low. Model the folded vein and curled edges in the mesh.
function brassica(heart){
  const geo=new T.PlaneGeometry(1,1,10,14)
  const {position:p,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
    const t=uv.getY(i),u=uv.getX(i)*2-1
    const edge=Math.abs(u),width=.04+Math.sin(t*PI)**.61*(.73+.58*t)
    const curl=.18*edge**2+.015*Math.exp(-u*u*55)+edge**3*.042*cos(34*t+u)
    const vein=.02*edge*sin(t*33-7*edge)+.02*u*sin(t*8)
    const y=heart?.5-.5*cos(t*PI):.23*t+.22*sin(3.3*t)
    const z=heart?.48*sin(t*PI*.96):t
    p.setXYZ(i,.46*u*width*(1+.043*sin(39*t+u)),y+width*(curl+vein),z+.06*width*edge)
  }
  geo.computeVertexNormals()
  return geo
}

function greens(a,crop,i,leaves){
  const head=group(crop)
  for(let j=0;j<17;j++){
    const turn=2.399*j+i,size=52-j*1.1+2.7*cos(i+j)
    const inner=j>=10
    a.piece(head,leaves[+inner],'leaf',inner?0xe4e4af:j%2?0x9da7b0:0x99bdad,
      0,.66*j,0,size,size,size,inner?-.04:-j*.086,turn)
  }
  return head
}

function fruitSkin(){
  const geo=new T.SphereGeometry(1,24,12),p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(x,z)
    const lobe=.053*cos(7*Math.atan2(z,x)+.53*sin(3*y))*(.45+.55*y*y)
    const radius=1+lobe+.061*y
    p.setXYZ(i,x*radius,y*(1-.29*Math.exp(-r*r*11)+lobe*r),z*radius)
  }
  geo.computeVertexNormals()
  return geo
}

function tomato(a,crop,i,leaf,fruit){
  const vine=group(crop)
  let base=[0,-1,0]
  for(let j=0;j<8;j++){
    const turn=i+j*2.4,top=[4*sin(turn*.5),13*(j+1),4*cos(turn*.6)]
    const tip=[top[0]+34*sin(turn),top[1]+13,top[2]+34*cos(turn)]
    a.rod(vine,'foliage',0x6e8a42,base,top,3.4-j*.21)
    a.rod(vine,'foliage',0x789652,top,tip,1.8)
    for(let k=0;k<5;k++){
      const t=.34+.15*k,h=20+k*.88
      a.piece(vine,leaf,'leaf',k%2?0x84ac72:0xa8b699,
        top[0]+(tip[0]-top[0])*t,top[1]+13*t,top[2]+(tip[2]-top[2])*t,
        h*.52,h*.66,h,.13+sin(k)*.18,turn+(k===4?0:k%2?1.16:-1.16))
    }
    base=top
  }
  // Match the ripening sequence and fruit positions of the hand-picked vine.
  const fruits=[[11.5,47,22],[-16,41,14],[6.4,77,12]].map(([x,h,z],j)=>{
    const cluster=group(vine,x,h,z)
    a.rod(cluster,'foliage',0x839e48,[-x,h>60?18:24,-z],[0,8,0],2.1)
    for(let k=0;k<5;k++)a.piece(cluster,leaf,'leaf',0xaebe69,0,8,0,5,5,7,.07,k*1.257)
    const red=group(cluster),green=group(cluster)
    a.piece(red,fruit,'fruitSkin',0xdf4727,0,0,0,13.2,11.1,12.6)
    a.piece(green,fruit,'fruitSkin',j===1?0xc99229:0xa9ac46,0,0,0,11,9.4,11)
    return {cluster,red,green}
  })
  return {vine,fruits}
}

function plot(a,garden,i,leaf,leaves,clod,fruit){
  const {x,z}=cropSites[i],patch=group(garden,x,0,z),crop=group(patch)
  patch.name='Plot_'+i
  // Leave the original plot anchor exportable even after harvest. A few
  // small clods sit in the furrow beyond the reach of the hoe.
  for(let j=0;j<6;j++){
    const u=19*sin(i+j*5.2)-11,v=41+5*cos(i+j),size=2+1.9*sin(j+i)**2
    a.piece(patch,clod,'earth',j%2?0xbe9d70:0x967e60,u,soilAt(x+u,z+v)-.8,v,
      size*1.4,size,size*1.1,j,i+j)
  }
  const head=greens(a,crop,i,leaves),{vine,fruits}=tomato(a,crop,i,leaf,fruit)
  const stake=group(crop),weed=group(patch,-31,0,25)
  a.rod(stake,'wood',0xc0a06b,[-9,-12,-14],[-4,128,-18],4.2)
  for(let j=0;j<8;j++){
    a.piece(weed,leaf,'leaf',j%2?0xc3b967:0x9aae66,0,0,0,11,24,25,-j*.124,j*2.4+i)
  }
  const tie=group(stake)
  for(const y of [43,76])a.rod(tie,'straw',0xb69567,[-6,y,-16],[0,y-3,2],2)
  let last
  return beds=>{
    const b=beds?.[i]
    if(last&&last.seed===b?.seed&&last.growth===b?.growth&&last.buried===b?.buried&&
      last.tilled===b?.tilled&&last.weed===b?.weed&&last.trusses===b?.trusses)return
    last={seed:b?.seed,growth:b?.growth,buried:b?.buried,tilled:b?.tilled,weed:b?.weed,trusses:b?.trusses}
    crop.position.y=soilAt(x,z,beds)-1
    weed.position.y=soilAt(x-31,z+25,beds)-2
    const planted=!!b?.buried&&b.growth>2
    head.visible=planted&&b.seed==='greens'
    vine.visible=planted&&b.seed==='tomato'
    stake.visible=!!b?.buried&&b.seed==='tomato'
    tie.visible=b?.growth>70
    weed.visible=!!b?.weed
    head.scale.setScalar(.22+(b?.growth||0)*.008)
    vine.scale.copy(head.scale)
    const picked=b?.trusses||0
    fruits.forEach(({cluster,red,green},j)=>{
      cluster.visible=j>=picked&&b?.growth>42
      red.visible=b?.growth>=100&&j===picked
      green.visible=!red.visible
    })
  }
}

export function kitchenGarden(a,yard,leaf){
  const garden=ground(yard,220,745)
  garden.name='Kitchen garden'
  garden.rotation.y=-.49
  const sculpt=furrows(a,garden),leaves=[brassica(false),brassica(true)]
  margins(a,garden,leaf)
  const clod=new T.DodecahedronGeometry(1),fruit=fruitSkin()
  a.surfaces.fruitSkin=new T.MeshStandardMaterial({roughness:.38})
  const plots=cropSites.map((_,i)=>plot(a,garden,i,leaf,leaves,clod,fruit))
  return beds=>{
    sculpt(beds)
    for(const plot of plots)plot(beds)
  }
}
