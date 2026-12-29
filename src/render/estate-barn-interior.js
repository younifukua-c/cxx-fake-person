import * as T from '/three/three.module.js'
import {hayBarn} from '../core/estate-layout.js'
import {hayloft,hayRacks,bundleHeight} from '../core/barn-space.js'
import {heldFeed,bundleScale} from './feed-portions.js'
import {winterHay} from './hay-roll.js'
import {feedLimit} from '../core/livestock.js'
import {group} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {axeModel} from './estate-woodlot.js'

const oak=0x845d3e,aged=0x6a4934,pine=0xac7950,steel=0x464444,brass=0xb39049
function assembly(p,name,x=0,y=0,z=0){
  const part=group(p,x,y,z)
  part.name=name
  return part
}

// All climbing positions are relative to the front of the deck. Leave
// the central landing open, including a handrail on either side of it.
export function gallery(a,p){
  const {beam,rod}=a
  const {edge,height,span,ladder,rungs}=hayloft
  const {length,width}=hayBarn
  const frame=assembly(p,'Loft')
  const run=length+edge,mid=edge-run/2,walk=width-28
  for(let i=0;i<22;i++){
    const x=walk*((i+.5)/22-.5)
    beam(frame,'wood',i%3?oak:aged,x,height-7,mid,walk/22-.65,14,run)
  }
  for(const z of [edge-12,mid,-length+12])
    beam(frame,'wood',aged,0,height-26,z,walk,24,21)
  for(const k of [-1,1]){
    const x=k*244
    for(const u of [105,334]){
      beam(frame,'wood',oak,k*u,(height-30)/2,edge-20,24,height-30,22)
      beam(frame,'iron',steel,k*u,25,edge-20,26,20,24)
      beam(frame,'wood',aged,k*(u+47),height-91,edge-21,143,13,16,0,0,k*.77)
      beam(frame,'wood',aged,k*u,height+47,edge-19,11,111,12)
    }
    for(const h of [48,99])beam(frame,'wood',oak,k*220,height+h,edge-22,246,11,11)
    for(let i=0;i<6;i++)beam(frame,'wood',i%2?aged:oak,x,29+39*i,edge-48,282,36,13)
    for(const dx of [-72,72])beam(frame,'iron',steel,x+dx,124,edge-39,8,234,4)
  }
  const steps=assembly(p,'Loft ladder')
  const lean=(ladder-edge)/height
  const z=y=>ladder-lean*y
  for(const k of [-1,1]){
    const x=k*span/2
    beam(steps,'wood',oak,x,height/2,(ladder+edge)/2,10,Math.hypot(height,edge-ladder),15,-Math.atan(lean))
    rod(steps,'iron',steel,[x,height-23,z(height-23)],[x,height+75,z(height+75)],7)
    rod(steps,'iron',steel,[x,height+75,z(height+75)],[x,height+77,edge-57],7)
    rod(steps,'iron',steel,[x,height+77,edge-57],[x,height,edge-57],6)
  }
  for(let i=1;i<=rungs;i++){
    const y=i*(height-6)/rungs
    beam(steps,'wood',i%3?pine:oak,0,y,z(y),span+9,7,12)
    for(const side of [-1,1])rod(steps,'iron',steel,[side*span/2,y,z(y)+4],[side*span/2,y,z(y)+9],3)
  }
  a.shade(steps,0,ladder-3,170,82,2)
}

function floor(a,p){
  const {length,width}=hayBarn
  const spacing=(width-20)/28
  for(let i=0;i<28;i++){
    const x=spacing*(i-13.5),seam=-length*(.33+.137*(i%4))
    for(const [lo,hi] of [[-length,seam],[seam,0]]){
      a.beam(p,'wood',i%5===2?0x684b35:0x70503c,x,-2,(lo+hi)/2,spacing-.45,6,hi-lo-.6)
      for(const z of [lo+6,hi-6])a.rod(p,'iron',steel,[x,.5,z],[x,1.2,z],2)
    }
  }
  a.beam(p,'wood',aged,0,-2,5,hayBarn.opening,8,12)
  for(const k of [-1,1]){
    a.beam(p,'wood',aged,k*325,4,-365,164,6,676)
    a.shade(p,k*297,-366,335,955,2)
    for(const z of [-286,-476])a.beam(p,'wood',oak,k*328,60,z,153,110,6)
  }
}

// Keep the ledger accessible after a package is collected. The two
// counters share joinery but only the west one has a drawer and ledger.
function counter(a,p,x,z,ledger){
  const {beam,rod}=a
  for(const k of [-1,1]){
    for(const side of [-1,1])beam(p,'wood',aged,x+k*66,49,z+side*51,14,93,14)
    beam(p,'wood',oak,x+k*67,60,z,12,56,106)
    beam(p,'wood',aged,x,65,z+56*k,131,62,9)
  }
  for(let i=-2;i<=2;i++)beam(p,'wood',oak,x,95,z+26*i,163,10,25.6)
  if(!ledger)return
  beam(p,'wood',pine,x,66,z+63,125,40,6)
  rod(p,'brass',brass,[x,65,z+64],[x,65,z+75],7)
  beam(p,'iron',steel,x,64,z+75,36,6,5)
  const book=assembly(p,'Stores ledger',x-12,102,z+12)
  book.rotation.y=.21
  beam(book,'matte',0x4f3626,0,0,0,90,5,56)
  for(const k of [-1,1]){
    beam(book,'matte',0xf1dbad,k*21,5,0,41,7,51,0,0,k*.06)
    for(let i=0;i<6;i++)beam(book,'matte',0x897559,k*21,8.75,-17+6*i,31,1,.9,0,0,k*.06)
  }
  rod(book,'wood',0xbb8339,[40,10,24],[56,10,-12],2.6)
}

function axeStand(a,p){
  const rack=assembly(p,'Axe stand',301,0,-390)
  for(const k of [-1,1]){
    a.beam(rack,'wood',aged,k*49,75,0,12,149,16)
    a.beam(rack,'wood',oak,k*49,9,8,17,16,88)
  }
  for(const h of [61,115])a.beam(rack,'wood',oak,0,h,9,112,21,8)
  for(const x of [-24,16]){
    a.rod(rack,'iron',steel,[x,87,8],[x,87,39],5)
    a.rod(rack,'iron',steel,[x,87,39],[x,98,39],5)
    a.beam(rack,'iron',steel,x,86,7,8,77,4)
  }
  const tool=assembly(rack,'Racked axe',-28,92,31)
  axeModel(a,tool)
  return tool
}

export function grainBin(a,p){
  const bin=assembly(p,'Feed bin',282,0,-154)
  const {beam,rod}=a
  for(const k of [-1,1]){
    for(let i=0;i<4;i++){
      beam(bin,'wood',i%2?oak:pine,0,19+i*22,k*67,159,21.5,7)
      beam(bin,'wood',oak,k*76,19+i*22,0,8,21.5,128)
    }
    for(const side of [-1,1])beam(bin,'iron',steel,k*66,51,side*71,9,88,3)
    rod(bin,'iron',steel,[k*75,96,-67],[k*43,96,-67],7)
  }
  for(let i=-2;i<=2;i++)beam(bin,'wood',aged,31*i,120,-113,30,9,106,.47)
  const fill=assembly(bin,'Cracked grain')
  beam(fill,'straw',0xe9b664,0,-5,0,142,10,126)
  const rng=noise(8641)
  const kernel=new T.SphereGeometry(1,6,4)
  for(let i=0;i<268;i++){
    const x=138*(rng()-.5),z=122*(rng()-.5)
    a.piece(fill,kernel,'matte',i%3?0xe7ba79:0xc49149,x,1,z,4,2.7,2.6,0,6*rng())
  }
  return fill
}

function woodPile(a,p){
  const logs=assembly(p,'Split kindling',-292,0,-392)
  const rng=noise(815)
  for(let row=0;row<4;row++){
    for(let i=0;i<5-row;i++){
      const x=(i-2+row/2)*29,y=21+row*25,z=51+12*rng()
      a.rod(logs,'bark',0x836142,[x,y,-59],[x,y,z],30)
      a.rod(logs,'wood',0xd5a56b,[x,y,z],[x,y,z+1.3],25)
      a.rod(logs,'wood',0x995835,[x,y,z+1.3],[x,y,z+1.7],10)
    }
  }
  return logs
}

// Use the same tied stalks, orientation and size on the rack and in hand.
function hayRack(a,room,{x,z,base},template,prefix){
  const rack=assembly(room,prefix+'rack',x,base,z)
  for(const side of [-1,1]){
    for(const back of [-1,1]){
      const top=back<0?171:59
      a.beam(rack,'wood',oak,back*23,top/2,side*42,6,top,7)
    }
    a.beam(rack,'wood',aged,0,51,side*42,49,11,7)
    a.rod(rack,'iron',steel,[18,51,side*42],[18,51,side*46],3)
  }
  for(let i=-1;i<=1;i++)a.beam(rack,'wood',pine,i*16,58,0,15.5,6,92)
  for(const h of [82,122,158])a.beam(rack,'wood',aged,-24,h,0,6,13,87)
  return Array.from({length:feedLimit},(_,i)=>{
    const bundle=template.clone()
    bundle.name=prefix+i
    bundle.rotation.y=-Math.PI/2
    bundle.position.y=bundleHeight(i)
    bundle.scale.setScalar(bundleScale)
    rack.add(bundle)
    return bundle
  })
}

export function barnInterior(a,p){
  const room=assembly(p,'Threshing floor')
  floor(a,room)
  gallery(a,room)
  counter(a,room,-288,-598,true)
  counter(a,room,290,-571,false)
  const parcel=assembly(room,'Tied parcel',290,122,-571)
  parcel.rotation.y=-.13
  a.beam(parcel,'matte',0xcc9c6c,0,0,0,84,43,57)
  a.beam(parcel,'matte',0x90704b,0,0,0,3,45,59)
  a.beam(parcel,'matte',0x80603d,0,0,0,86,45,3)
  a.beam(parcel,'matte',0xf6e3c0,19,22,12,27,1,15)
  const fieldaxe=axeStand(a,room),wood=woodPile(a,room),grain=grainBin(a,room)
  const bundle=heldFeed(new T.Group(),'hay')
  const reserve=winterHay(a,room)
  const stacks=hayRack(a,room,hayRacks.floor,bundle,'Hay allowance ')
  const loft=hayRack(a,room,hayRacks.loft,bundle,'Loft hay ')
  const edge=assembly(p,'Barn section edge')
  edge.visible=false
  const {width,length,opening}=hayBarn
  for(const k of [-1,1]){
    const span=(width-opening)/2
    a.beam(edge,'stone',0x90806a,k*(opening+span)/2,10,0,span,34,23)
    a.beam(edge,'wood',aged,k*(opening+span)/2,31,0,span,8,17)
  }
  a.beam(edge,'stone',0x8b7a66,width/2,11,-length/2,23,36,length)
  a.beam(edge,'wood',aged,width/2,32,-length/2,19,7,length)
  return ({hay=2,loftHay=2,grain:quantity=feedLimit,wood:stock=true,fieldaxe:racked=true,parcel:waiting=false},visible,occupied,eyes)=>{
    room.visible=visible
    edge.visible=occupied&&!eyes
    if(!visible)return
    reserve(hay,occupied)
    for(let i=0;i<stacks.length;i++){
      stacks[i].visible=i<hay
      loft[i].visible=i<loftHay
    }
    wood.visible=!!stock
    parcel.visible=!!waiting
    fieldaxe.visible=!!racked
    grain.visible=quantity>0
    grain.position.y=16+18*Math.min(feedLimit,quantity)
  }
}
