import * as T from '/three/three.module.js'
import {ground,group} from './estate-craft.js'
import {granary,hayBarn,siloBase} from '../core/estate-layout.js'
import {hatchYaw} from '../core/farm-fixtures.js'
import {trackHandle} from './house-reach.js'

const {r,height}=granary
const zinc=0x829196,edge=0x536169,straps=0x574d45,rust=0x805338
const staveCount=26
const tau=Math.PI*2

// The shallow rebates run the full height of the vertical staves. The
// scanned plaster continues around the circumference at a fixed scale.
// The base takes splash from the apron and the joints hold more moisture.
function concreteShell(a,body){
  const xyz=[],uv=[],colors=[],indices=[]
  const sections=[[0,-2.5],[.044,0],[.48,0],[.956,0],[1,-2.5]]
  const lifts=[[19,.54],[62,.69],[119,.9],[215,1],[height-86,1],[height-18,.91],[height,.78]]
  const tints=[0xc6b9a0,0xbfb198,0xb8ac96,0xc4b79e,0xb6ac94,0xc1b49d,0xb8aa91]
  const shade=new T.Color()
  for(let i=0;i<staveCount;i++){
    for(let j=0;j<sections.length;j++){
      const [t,inset]=sections[j]
      const angle=(i+t)*tau/staveCount
      for(let k=0;k<lifts.length;k++){
        const [h,wear]=lifts[k]
        xyz.push(Math.sin(angle)*(r+inset),h,Math.cos(angle)*(r+inset))
        uv.push(angle*r/287,h/287)
        shade.set(tints[i%tints.length]).multiplyScalar(wear*(inset?.73:1))
        colors.push(shade.r,shade.g,shade.b)
        if(!j||!k)continue
        const idx=xyz.length/3-1,pre=idx-lifts.length
        indices.push(pre-1,idx-1,pre,pre,idx-1,idx)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mix=a.surfaces.matte.clone()
  mix.vertexColors=true
  const shell=new T.Mesh(geo,mix)
  shell.castShadow=shell.receiveShadow=true
  body.add(shell)
}

function staveHoops(a,body){
  const apron=new T.CylinderGeometry(1,1,1,52)
  a.piece(body,apron,'stone',0x7d715f,0,5,0,r+14,26,r+14)
  a.piece(body,apron,'matte',0x84745f,0,25,0,r+6,18,r+6)
  const hoop=new T.LatheGeometry([
    new T.Vector2(r-2,-2.4),new T.Vector2(r+2,-2.4),
    new T.Vector2(r+2,2.4),new T.Vector2(r-2,2.4)
  ],78)
  // Closer spacing at the foot takes the heavier load from stored feed.
  const couplers=group(body)
  couplers.rotation.y=.96
  for(const [i,h] of [54,128,215,322,446,580,721,867,height-23].entries()){
    a.piece(body,hoop,'iron',i<3?straps:edge,0,h,0,1,1,1)
    a.rod(couplers,'iron',straps,[-22,h,r+5],[22,h,r+5],5)
    for(const k of [-1,1])a.beam(couplers,'iron',rust,k*12,h,r+3,5,12,11)
  }
}

function zincCap(a,body){
  const {piece,rod}=a
  const cap=group(body,0,height,0)
  const radius=r+13,rise=98
  const drum=new T.CylinderGeometry(1,1,1,40)
  piece(cap,drum,'iron',edge,0,0,0,radius,11,radius)
  const cone=new T.CylinderGeometry(28,radius,rise,20,1,true).toNonIndexed()
  cone.computeVertexNormals()
  piece(cap,cone,'iron',zinc,0,5+rise/2,0,1,1,1)
  for(let i=0;i<20;i++){
    const angle=i*tau/20,x=Math.sin(angle),z=Math.cos(angle)
    rod(cap,'iron',edge,[radius*x,5,radius*z],[28*x,rise+6,28*z],3.4)
  }
  piece(cap,drum,'iron',0x3f4040,0,rise+21,0,29,41,29)
  for(const h of [7,17,27])piece(cap,drum,'iron',edge,0,rise+h,0,32,5,32)
  piece(cap,new T.CylinderGeometry(8,41,21,20),'iron',zinc,0,rise+50,0,1,1,1)
  piece(cap,drum,'iron',edge,0,rise+60,0,10,5,10)
}

function ladder(a,body){
  const rack=group(body)
  rack.rotation.y=-.46
  const {rod,beam}=a
  const out=r+24,top=height+83
  for(const sign of [-1,1]){
    const x=sign*28
    beam(rack,'iron',edge,x,(top+47)/2,out,5,top-47,8)
    for(let y=83;y<height;y+=169)
      beam(rack,'iron',straps,x,y,r+8,6,7,36)
    rod(rack,'iron',edge,[x,top,out],[x,top,r-12],5)
  }
  for(let y=68;y<=height;y+=35)rod(rack,'iron',zinc,[-28,y,out],[28,y,out],3.7)
  const cage=new T.TorusGeometry(46,2,5,16,Math.PI)
  const bottom=310,count=6
  for(let j=0;j<=count;j++){
    const y=bottom+j*(top-bottom)/count
    a.piece(rack,cage,'iron',edge,0,y,out+11,1,1,1,Math.PI/2)
    for(const k of [-1,1])rod(rack,'iron',edge,[k*46,y,out+11],[k*28,y,out],4)
  }
  for(let j=0;j<=4;j++){
    const x=46*Math.cos(Math.PI*j/4),z=out+11+46*Math.sin(Math.PI*j/4)
    beam(rack,'iron',edge,x,(bottom+top)/2,z,3,top-bottom,3)
  }
}

function inspectionDoor(a,body,yard){
  const door=group(body)
  door.rotation.y=hatchYaw
  const {beam,rod}=a
  beam(door,'iron',edge,0,112,r-3,110,156,23)
  beam(door,'iron',0x383b39,0,112,r+11,96,142,6)
  const hinge=group(door,-48,0,r+19),leaf=group(hinge,48,0,-r-19)
  hinge.name='Silo access hinge'
  beam(leaf,'iron',0x726d5d,0,112,r+15,91,138,5)
  for(const h of [63,161]){
    beam(leaf,'iron',straps,-26,h,r+19,46,8,4)
    rod(door,'iron',rust,[-48,h-10,r+19],[-48,h+10,r+19],7)
    for(const x of [-39,-10])rod(leaf,'iron',zinc,[x,h,r+20],[x,h,r+24],4)
  }
  beam(leaf,'iron',edge,43,110,r+19,30,12,5)
  rod(leaf,'iron',straps,[34,115,r+22],[25,89,r+27],5)
  beam(door,'iron',zinc,0,191,r+7,118,5,40,.22)
  const grip=group(leaf,30,103,r+24)
  grip.name='Silo latch grip'
  return (opening,mark)=>{
    hinge.rotation.y=-1.26*opening
    if(mark)trackHandle(mark,grip,yard)
  }
}

export function buildSilo(a,yard){
  const body=ground(yard,...siloBase)
  body.name='Feed silo'
  body.rotation.y=hayBarn.yaw
  a.shade(body,0,0,r*3.3,r*3.3)
  concreteShell(a,body)
  staveHoops(a,body)
  zincCap(a,body)
  ladder(a,body)
  return inspectionDoor(a,body,yard)
}
