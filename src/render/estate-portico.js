import * as T from '/three/three.module.js'
import {finishSurface} from './estate-surfaces.js'
import {porchSlates} from './estate-slate.js'

// Rounded nosings, with the scan wrapped from the tread onto the riser.
// Work in actual slab units so the rounding stays constant at cut ends.
function tread(length,offset){
  const g=new T.BoxGeometry(length,8,22,5,4,4)
  const {position,normal,uv}=g.attributes
  for(let i=0;i<position.count;i++){
    const v=new T.Vector3().fromBufferAttribute(position,i)
    const d=v.clone().clamp(new T.Vector3(-length/2+.6,-3.6,-10.5),
      new T.Vector3(length/2-.6,3,9.65))
    const n=v.sub(d).normalize()
    d.addScaledVector(n,.64)
    if(d.y>1&&d.z>8)d.y-=.17+.13*Math.sin(d.x*.32+offset)
    uv.setXY(i,offset+(d.x+n.x*d.z)/112,(d.z+d.y*.83)/112+offset*.39)
    position.setXYZ(i,d.x,d.y,d.z)
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  return g
}

function shaft(lower){
  const profile=[[11,7],[11,10],[12.8,11],[13,13],[12,14],[10.5,15],
    [10,17],[11,18],[11,20],[10.1,21],[10,28],[10.1,103],[9.7,164],
    [8.65,262],[8.4,285],[9.3,286],[9.4,288],[8.4,289],[8.5,294],
    [10,296],[11.8,298],[12.4,301],[12.4,303]]
  // Section above the switch. The cap is inside the upper shaft in the
  // exterior view and closes the cut when the canopy is out of sight.
  const section=lower?[...profile.slice(0,13),[9.68,164],[0,164]]:profile.slice(12)
  const g=new T.LatheGeometry(section.map(pair=>new T.Vector2(...pair)),32)
  const {position,uv}=g.attributes
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)
    uv.setXY(i,uv.getX(i)*.48,y/141)
  }
  return g
}

// All column centres, step elevations and the open half of the doorway
// coincide with the existing playable threshold.
export function portico(a,porch,canopy,deck=porch){
  const {beam,rod,piece,surfaces}=a
  const pale=0xede3ce,edge=0xc7bcaa,shade=0x928975
  const limestone=finishSurface('plaster')
  limestone.name='Honed limestone'
  limestone.normalScale.setScalar(.35)
  limestone.roughness=.72
  surfaces.limestone=limestone
  const base=shaft(true),columns=shaft(false)
  for(let i=0;i<3;i++){
    const edges=i===1?[-134.5,-91,-27,37,101,134.5]:[-134.5,-67,1,69,134.5]
    const y=-6.64-i*6,z=120+i*21
    beam(deck,'matte',0x635947,0,y-1.6,z-1,268,8,21)
    for(let j=1;j<edges.length;j++){
      const x=(edges[j]+edges[j-1])/2
      const stone=tread(edges[j]-edges[j-1]-.48,.41*j+.33*i)
      const tint=new T.Color([0xd8c9b6,0xd9d2c6,0xe5ded2,0xc5bba9][(j+i)%4])
      piece(deck,stone,'stone',tint.multiplyScalar(1-.087*i),x,y,z,1,1,1)
    }
  }
  for(const side of [-1,1]){
    const x=127*side
    piece(deck,base,'limestone',pale,x,0,99,1,.97,1)
    piece(porch,columns,'limestone',pale,x,0,99,1,.97,1)
    beam(deck,'stone',edge,x,2,99,28,13,28)
    for(const [y,w,h,tint] of [[8,26,3,pale],[292,27,3,edge],[295,30,4,pale]])
      beam(y<10?deck:porch,'limestone',tint,x,y,99,w,h,w)
  }
  // The architrave bears on both capitals. Reveal the underside of the
  // cornice, and use a recessed timber tympanum rather than an open truss.
  for(const [y,w,h,d,tint] of [[297,280,3,24,shade],[302,282,9,25,edge],
    [307,282,2,28,pale],[311,274,7,28,edge],[316,254,3,32,pale]]){
    beam(porch,'limestone',tint,0,y,99,w,h,d)
  }
  for(let i=-11;i<=11;i++){
    const x=i*11,height=52-Math.abs(x)*.42
    beam(porch,'limestone',pale,x,311,115,6,7,6)
    beam(porch,'wood',0x684a36,x,317+height/2,93,10.8,height,9)
  }
  for(const side of [-1,1]){
    for(const [y,z,h,tint] of [[333,127,10,edge],[337,134,4,pale]])
      beam(porch,'limestone',tint,side*75,y,z,164,h,13,0,0,-side*.4)
  }
  porchSlates(a,canopy)
  rod(porch,'brass',0x634a30,[91,307,105],[91,319,105],3)
  // Stop the panel and brass hardware short of the clear side.
  for(const [y,h] of [[80,82],[199,112]]){
    for(const x of [47,89]){
      beam(porch,'wood',0x533622,x,y,-107,40,h,5)
      beam(porch,'wood',0x825231,x,y,-104,32,h-10,4)
      for(const s of [-1,1]){
        beam(porch,'wood',0x976848,x+s*17.8,y,-102,2.6,h-6,4)
        beam(porch,'wood',0x976848,x,y+s*(h/2-3),-102,38,2.8,4)
      }
    }
  }
  beam(porch,'brass',0xab8453,23,120,-102,9,29,3)
  rod(porch,'brass',0xcc9a54,[23,121,-101],[23,121,-94],5)
  a.oval(porch,'brass',0xd2a75e,23,121,-93,5,5,4)
}
