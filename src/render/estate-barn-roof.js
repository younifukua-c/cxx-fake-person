import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'
import {hayBarn} from '../core/estate-layout.js'

const zinc=[0x9caaad,0x99a6ab,0x8999a0,0x9ba8a9,0x919fa2]
const darkZinc=0x53656b,flashing=0x7c8a8c,paint=0xe4ddc9

// A standing seam carries on uninterrupted from ridge to gutter. The
// double fold and the drip edge have real silhouettes at grazing angles.
function sheetGeometry(pitch,run){
  const vertices=[],uv=[],triangles=[]
  const section=[[0,0],[pitch-3,0],[pitch-2.6,3.5],[pitch,3.5],[pitch,0]]
  const quad=(p,q,r,s,w,h)=>{
    const i=vertices.length/3
    vertices.push(...p,...q,...r,...s)
    uv.push(0,0,0,h/240,w/240,0,w/240,h/240)
    triangles.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  for(let i=1;i<section.length;i++){
    const [u,h]=section[i-1],[v,k]=section[i]
    quad([u,h,0],[u,h,run],[v,k,0],[v,k,run],Math.hypot(v-u,k-h),run)
    if(i!==section.length-1)
      quad([u,h,run],[u,-4,run],[v,k,run],[v,-4,run],v-u,h+4)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  return geo
}

function roofPlane(a,b,side,x,y,z,span,fall,width){
  const roof=group(b,x,y,z)
  roof.rotation.order='YXZ'
  roof.rotation.y=side*Math.PI/2
  roof.rotation.x=Math.atan2(fall,span)
  const run=Math.hypot(span,fall),count=Math.round(width/61),pitch=width/count
  const sheet=sheetGeometry(pitch,run)
  for(let i=0;i<count;i++){
    const tint=zinc[(i*3+Math.floor(i/3))%zinc.length]
    a.piece(roof,sheet,'iron',tint,i*pitch-width/2,0,0,1,1,1)
  }
  a.beam(roof,'wood',0x543d2b,0,-6,run/2,width,10,run)
  for(const end of [-1,1]){
    const rake=end*(width/2-1)
    a.beam(roof,'paintedSiding',paint,rake,-10,run/2,9,22,run)
    a.beam(roof,'iron',flashing,rake,1,run/2,14,4,run+2)
    a.beam(roof,'paintedSiding',0x91765c,rake-end*7,-20,run/2,5,6,run-5)
  }
  return roof
}

function rainGoods(a,b,x,y,length){
  const {beam,rod}=a,side=Math.sign(x)
  const gutterX=x+side*6
  beam(b,'paintedSiding',paint,x-side*9,y-15,-length/2,10,24,length+48)
  rod(b,'iron',darkZinc,[gutterX,y-11,23],[gutterX,y-11,-length-23],15)
  rod(b,'iron',flashing,[gutterX+side*7,y-6,23],[gutterX+side*7,y-6,-length-23],3)
  for(let z=0;z>=-length;z-=100)
    beam(b,'iron',0x505758,gutterX,y-15,z,18,10,3)
  const pipeX=x-side*13
  const turns=[[gutterX,y-10,-38],[gutterX,y-42,-38],[pipeX,y-71,-38],
    [pipeX,29,-38],[pipeX,11,-21],[pipeX,11,6]]
  for(let i=1;i<turns.length;i++)rod(b,'iron',flashing,turns[i-1],turns[i],12)
  for(const [u,h,z] of turns.slice(1,-1))a.oval(b,'iron',flashing,u,h,z,6.4,6.4,6.4)
  for(const h of [60,191,322])beam(b,'iron',darkZinc,pipeX-side*6,h,-38,27,6,14)
}

// The ventilator straddles the ridge. Four banks of slanted blades sit
// inside corner boards, with a dark shaft and a folded, four-sided hood.
function cupola(a,b,y,z){
  const {beam,rod,piece}=a
  const tower=group(b,0,y,z)
  beam(tower,'iron',darkZinc,0,-16,0,149,79,149)
  beam(tower,'paintedSiding',0x953a2f,0,23,0,143,42,143)
  beam(tower,'paintedSiding',paint,0,40,0,155,10,155)
  beam(tower,'wood',0x2a1e18,0,93,0,102,104,102)
  for(const side of [-1,1]){
    for(const end of [-1,1])
      beam(tower,'paintedSiding',paint,side*62,92,end*62,14,106,14)
    for(let h=53;h<138;h+=13){
      beam(tower,'paintedSiding',0x93392c,0,h,side*62,112,6,21,side*.48)
      beam(tower,'paintedSiding',0x93392c,side*62,h,0,21,6,112,0,0,-side*.48)
    }
  }
  beam(tower,'paintedSiding',paint,0,144,0,154,14,154)
  beam(tower,'iron',darkZinc,0,152,0,181,6,181)
  const peak=new T.CylinderGeometry(9,129,83,4,1,false,Math.PI/4)
  piece(tower,peak,'iron',flashing,0,196,0,1,1,1)
  for(const s of [-1,1])for(const t of [-1,1])
    rod(tower,'iron',darkZinc,[s*91,155,t*91],[s*5,238,t*5],4)
  rod(tower,'iron',darkZinc,[0,235,0],[0,310,0],5)
  a.oval(tower,'brass',0xc09956,0,253,0,11,13,11)
  const vane=group(tower,0,286,0)
  vane.rotation.y=-.32
  rod(vane,'iron',darkZinc,[-67,0,0],[62,0,0],4)
  for(const s of [-1,1]){
    beam(vane,'iron',darkZinc,-51,8*s,0,30,15,3,0,0,-s*.25)
    beam(vane,'iron',darkZinc,49,6*s,0,26,6,4,0,0,-s*.49)
  }
}

export function barnRoof(a,b,leanHeight,leanFall){
  const {length,width,eaves,rise,bay,setback}=hayBarn
  const half=width/2,crest=eaves+rise,span=half+27,fall=rise*span/half
  for(const side of [-1,1]){
    roofPlane(a,b,side,0,crest,-length/2,span,fall,length+54)
    rainGoods(a,b,side*span,crest-fall,length)
  }
  a.beam(b,'iron',flashing,0,crest+1,-length/2,22,9,length+62)
  cupola(a,b,crest,-length*.58)
  const wing=length-setback,slope=leanFall*(bay+23)/bay
  roofPlane(a,b,1,half,leanHeight,-setback-wing/2,bay+23,slope,wing+50)
  a.beam(b,'iron',darkZinc,half+6,leanHeight,-setback-wing/2,13,22,wing+52)
  a.beam(b,'paintedSiding',paint,half+bay+16,leanHeight-slope-13,-setback-wing/2,9,18,wing+51)
}
