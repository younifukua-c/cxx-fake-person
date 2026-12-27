import * as T from '/three/three.module.js'
import {assembly,attach,cap,consolidate,flutes,plate,ring,screw,turned} from './camera-hardware.js'
import {coatedGlass} from './camera-finish.js'
import {dialScale,inscription,makersMark,seatShadow} from './camera-engraving.js'
import {optics} from './camera-optics.js'

function dial(deck,m,x,r,h,scale){
  const knob=assembly(deck,'Exposure dial',x,0,0)
  seatShadow(knob,0,0,.08,r)
  cap(knob,m.black,r+.7,1.05,0,0,0)
  cap(knob,m.nickel,r-.32,h-1,0,0,1)
  flutes(knob,m.steel,r,1.52,h-2.12,64)
  ring(knob,m.brass,r-.51,r-1.31,.65,0,0,h-.1)
  cap(knob,m.lacquer,r-1.26,.48,0,0,h-.02)
  dialScale(knob,r-1.4,h+.52,scale)
  cap(knob,m.nickel,r*.33,.57,0,0,h+.5)
  screw(knob,m,0,0,h+1,r*.154)
  plate(knob,m.red,1.26,2.74,.28,0,-r-2,.1,.28)
  consolidate(knob)
}

function topDeck(body,m){
  const deck=assembly(body,'Top plate',0,0,0)
  deck.rotation.x=-Math.PI/2
  // In this frame +Y points towards the subject, +Z is the top surface.
  plate(deck,m.black,155,34,85,0,0,-2,8,1.4)
  plate(deck,m.wrap,155.5,35,61.3,0,0,-10.1,8.1,.65)
  plate(deck,m.bronze,155.7,35.2,.81,0,0,20.97,8.1)
  plate(deck,m.nickel,156,35.3,18.1,0,0,30.8,8.3,1.45)
  plate(deck,m.steel,155.8,35.1,.97,0,0,40.29,8.3)
  plate(deck,m.nickel,155.8,35,4.7,0,0,-43.5,8.3,1.32)
  plate(deck,m.blue,155,34,.9,0,0,-46,8)
  const top=assembly(deck,'Controls',0,0,40.8)
  dial(top,m,-54,13.2,7.2,['A','4','8','15','30','60','125','250','500','1K','2K','B'])
  dial(top,m,31,10.7,5.9,['0','+1','+2','+3','±','-3','-2','-1'])
  seatShadow(top,55,2,.07,10.6)
  cap(top,m.black,10.6,1.7,55,2,0)
  cap(top,m.brass,9.2,3,55,2,1.55)
  ring(top,m.black,8.6,6.39,.84,55,2,4.5)
  ring(top,m.nickel,7.96,6.45,1.2,55,2,5.2)
  const release=turned(top,m.red,[[0,0],[6.3,0],[6.25,1.4],[5.78,1.95],[4.9,2.12],[2,2.38],[0,2.4]],55,2,5.1)
  // Preserve the moving release when batching the static metalwork.
  const shutter=assembly(top,'Release')
  shutter.add(release)
  plate(top,m.blue,24,22,1.6,0,.5,.71,1.3)
  plate(top,m.rubber,19,19,1.12,0,.5,1.89,1)
  for(const s of [-1,1]){
    plate(top,m.steel,2.8,20,3.2,10.25*s,.7,2.65,.7)
    plate(top,m.steel,5.6,19.4,1.13,8.85*s,.71,4.57,.63)
    screw(top,m,72*s,0,0)
    screw(top,m,16*s,11,0)
  }
  for(const [x,y] of [[-3.6,3.8],[3.6,3.8],[0,-2],[-3.6,-6],[3.6,-6]])cap(top,m.brass,1.2,.38,x,y,2.42)
  consolidate(top)
  consolidate(deck)
  return shutter
}

function fittings(body,m){
  for(const side of [-1,1]){
    const lug=assembly(body,'Strap lug',side*77.3,10,0)
    lug.rotation.y=side*Math.PI/2
    cap(lug,m.blue,5.3,1.4,0,0,0)
    cap(lug,m.nickel,3.23,3.8,0,0,.95)
    ring(lug,m.bronze,3.8,1.31,1.45,0,0,4.52)
    attach(lug,new T.TorusGeometry(5.45,1.06,10,48),m.steel,0,-4.3,3.1).rotation.y=.26*side
    consolidate(lug)
  }
  const base=assembly(body,'Tripod socket',0,-46.45,0)
  base.rotation.x=Math.PI/2
  ring(base,m.nickel,7.5,3.3,1,0,0,0)
  cap(base,m.black,3.37,.29,0,0,0)
  for(const s of [-1,1]){
    for(const y of [-10,10])screw(base,m,s*66,y,.04)
    plate(base,m.rubber,30,3,.77,s*43,-10,.36,1)
  }
  plate(base,m.black,49,19,.48,38,3,.24,2)
  plate(base,m.blue,47.8,17.7,.55,38,3,.5,2)
  for(let i=0;i<6;i++)plate(base,m.black,.62,9,.52,49+i*1.5,3,.87,.2)
  consolidate(base)
}

function finder(face,m,x,y,w,h,z){
  plate(face,m.rubber,w+5,h+4,3.3,x,y,z,2.4)
  plate(face,m.steel,w+2.3,h+2,1.72,x,y,z+1.92,1.28)
  plate(face,m.black,w+1,h+1,1.7,x,y,z+2.29,1.12)
  plate(face,coatedGlass(w*.51,true),w,h,1,x,y,z+3.19,.94)
}

function frontPanel(front,m,bright,led){
  const grip=assembly(front,'Leather grip',-60,-10,16.7)
  plate(grip,m.black,33.3,62,13,0,0,4.42,5.8,4.6)
  plate(grip,m.hide,32,61,13.8,-.08,0,5.43,5.4,4.58)
  plate(grip,m.bronze,.9,54,.58,10,0,12.38,.37)
  for(let row=-12;row<=12;row++)plate(grip,m.bronze,.46,1.2,.35,-9.2,row*2.06,12.39,.18,.12)
  plate(grip,m.lacquer,16.8,8,1,0,16,12.72,1)
  inscription(grip,16,8,0,16,13.3,p=>{
    p.fillStyle='#efc389';p.font='bold 4.36px Georgia';p.fillText('PV-35',0,.23)
  })
  consolidate(grip)
  makersMark(front,17.8)
  finder(front,m,55,30.9,20,10,17.5)
  plate(front,m.blue,30,12.7,2,-52,31,17.8,1.8)
  plate(front,m.steel,28,10.6,1.5,-52,31,18.4,1.2)
  plate(front,bright,26.8,8.8,1.18,-52,31,18.93,.8)
  for(let i=-10;i<=10;i++)plate(front,m.steel,.39,8.49,.45,-52+i*1.25,31,19.55,.14,.14)
  for(const x of [-31,32]){
    cap(front,m.bronze,3.22,1,x,31,17.5)
    cap(front,x>0?led:m.black,2.46,1.3,x,31,18.24,.51)
  }
  for(const s of [-1,1])screw(front,m,68*s,24,17.62)
  seatShadow(front,51,-21,17.55,5.3,2)
  cap(front,m.black,5.38,2.43,51,-21,17.47)
  cap(front,m.nickel,4.33,1.3,51,-21,19.83)
  cap(front,m.red,3.42,.97,51,-21,21)
  for(let i=0;i<5;i++)plate(front,m.rubber,1.49,8,.77,53+i*2.8,8,17.68,.6)
  consolidate(front)
  return optics(front,m)
}

function backPanel(back,m,led){
  // All four switches share the projection used by .camBack in field-camera.css.
  plate(back,m.black,109,64,4,-19,-6.5,19.25,3.2,1.1)
  plate(back,m.blue,106.7,62.6,1.2,-19,-6.5,21.5,2.7)
  plate(back,m.nickel,101.4,58,.79,-19,-6.5,22.28,1.5)
  plate(back,m.rubber,100.7,57.3,1,-19,-6.5,22.64,1.24)
  plate(back,coatedGlass(58,true),98,55,.76,-19,-6.5,23,.8)
  for(const x of [-70,32])for(const y of [-35.1,22.1])screw(back,m,x,y,22,.81)
  finder(back,m,-59,31.7,16,8,18)
  plate(back,m.blue,83.45,14.72,1.65,-1,31.73,18.2,2.12)
  plate(back,m.rubber,81.32,12.5,.94,-1,31.73,19.2,1.4)
  for(let i=0;i<4;i++)plate(back,m.black,1.36,6.6,.6,46+i*2.17,32,17.79,.45)
  cap(back,m.black,6.4,1.47,67,32,17.55)
  cap(back,m.lacquer,5.55,1.41,67,32,18.9)
  cap(back,led,1.63,.84,57.3,32,17.6)
  for(const x of [46,66])for(const y of [10,-18]){
    const shutter=y===10&&x===46
    seatShadow(back,x,y,17.55,9.2,1.9)
    cap(back,m.black,9.8,2,x,y,17.42)
    ring(back,shutter?m.brass:m.steel,9.28,7.69,1.36,x,y,19.34)
    cap(back,m.blue,7.74,1.13,x,y,19.42)
    cap(back,m.lacquer,7.39,.8,x,y,20.54)
    ring(back,m.black,6.52,6.22,.28,x,y,21.27)
  }
  consolidate(back)
}

export function cameraBody(scene,m){
  const body=assembly(scene,'Pineveil PV-35')
  const shutter=topDeck(body,m)
  fittings(body,m)
  const bright=new T.MeshBasicMaterial(),led=new T.MeshBasicMaterial()
  const front=assembly(body,'Front')
  front.rotation.y=Math.PI
  const iris=frontPanel(front,m,bright,led)
  backPanel(body,m,led)
  function status(lit,recording,shooting){
    bright.color.setHex(lit?0xfffbea:0x938878)
    led.color.setHex(recording?0xff3012:0x450f0b)
    shutter.position.z=shooting?-1.5:0
    iris.scale.setScalar(shooting?.82:1)
  }
  status(false,false,false)
  return {body,status}
}
