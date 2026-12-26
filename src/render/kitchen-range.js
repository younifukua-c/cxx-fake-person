import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'
import {cookMetals} from './kitchen-metals.js'
import {extractor} from './kitchen-hood.js'
import {counterLift} from '../core/kitchen-layout.js'

const shell=0x273233,black=0x1e1c1a,iron=0x3b3936,steel=0xc6b8a4,brass=0xc39152
const sides=[-1,1],tau=Math.PI*2
const panBase=91

// Broad outer drip well, replaceable brass crown, black cap and separate
// grate. The four side trivets join the perimeter rail rather than floating.
function burner(a,p,x,z,r,centre){
  const {turn,rod,rounded}=a
  const ring=(kind,c,path)=>turn(p,kind,c,x,84.8,z,path,r,1,r)
  ring('nickel',0xb2a695,[[0,0],[.91,0],[1,.4],[1,.8],[.95,1.1],[.83,.44],[.56,.36],[0,.36]])
  ring('blackiron',black,[[0,0],[.65,.8],[.63,1.7],[.58,1.9],[0,1.9]])
  ring('brushed',brass,[[.35,1.7],[.58,1.7],[.57,3],[.32,3]])
  ring('blackiron',0x242323,[[0,2.95],[.64,2.95],[.65,3.35],[.59,3.75],[.53,3.82],[.51,3.68],[.49,3.82],[0,3.9]])
  // Ceramic spark electrode at the rear of each burner head.
  const spark=z-r*.76
  rod(p,'enamel',0xcbbda4,[x,85,spark],[x,88.15,spark],1.28)
  rod(p,'nickel',steel,[x,88.08,spark],[x,88.76,spark],.52)
  rod(p,'nickel',steel,[x,88.64,spark],[x,88.64,spark+.8],.43)
  const count=centre?32:18
  for(let i=0;i<count;i++){
    const t=i*tau/count,c=Math.cos(t),s=Math.sin(t)
    rod(p,'blackiron',black,[x+r*.54*c,87.25,z+r*.54*s],[x+r*.59*c,87.25,z+r*.59*s],.69)
  }
  for(const u of sides)for(const v of sides){
    const near=.53*r,far=centre?16.3:10.5
    const l=(far-near)*Math.SQRT2,angle=-Math.PI/4*u*v
    rounded(p,'blackiron',0x534f49,x+u*(far+near)/2,panBase-1.55,z+v*(far+near)/2,l+1,3.1,2.05,.62,0,angle)
    rounded(p,'blackiron',iron,x+u*(far-.9),87,z+v*(far-.9),4,5.1,2.3,.63,0,angle)
  }
}

function controls(a,p){
  const {rod,oval,turn,rounded}=a
  rounded(p,'japan',shell,0,72,28,81,17,5,1.4)
  for(let i=-2;i<=2;i++){
    const x=i*15.6
    const dial=(kind,c,z,profile)=>turn(p,kind,c,x,72,z,profile,1,1,1,Math.PI/2)
    dial('nickel',steel,30,[[0,0],[6,0],[6,.8],[5.7,1.35],[0,1.35]])
    dial('japan',black,31.3,[[0,0],[5.4,0],[5.3,.5],[0,.6]])
    dial('brushed',brass,31.9,[[0,0],[4.1,0],[4.4,.4],[4.26,.74],[4.26,3.24],[4.4,3.7],[3.8,4.2],[3.56,4.12],[0,4.12]])
    dial('japan',i===0?0x922d20:0x252320,36,[[0,0],[3.72,0],[3.54,.59],[3.08,.86],[0,.96]])
    for(let j=-4;j<=4;j++){
      const t=j*.49
      if(j%2)oval(p,'enamel',0xe6d8c3,x+Math.sin(t)*4.93,72+Math.cos(t)*4.93,31.98,.19,.19,.15)
      else{
        const tick=r=>[x+Math.sin(t)*r,72+Math.cos(t)*r,31.89]
        rod(p,'nickel',0xffeaca,tick(4.59),tick(5.24),.29)
      }
    }
    for(let j=0;j<20;j++){
      const t=j*tau/20,u=x+4.33*Math.cos(t),v=72+4.33*Math.sin(t)
      rod(p,'nickel',0x876746,[u,v,32.5],[u,v,35.5],.31)
    }
    if(i)rounded(p,'nickel',0xebd3a6,x,74,37,.6,2.65,.52,.21)
  }
}

function oven(a,p){
  const {rod,rounded,beam,turn}=a
  rounded(p,'japan',0x37322d,0,36,26,79,50,7,2.45)
  rounded(p,'nickel',steel,0,33,29,68,31,2.6,1.21)
  rounded(p,'blackiron',0x191816,0,33,30,65,29,2.2,1.04)
  for(const h of [24,31,38]){
    beam(p,'nickel',0x70655b,0,h,31.2,58,.64,.5)
    for(let k=-6;k<=6;k++)rod(p,'nickel',0x544b42,[k*4.4,h,31.2],[k*4.23,h+3,31.25],.28)
  }
  rounded(p,'ovenGlass',0xa2abb6,0,33,31.8,62,26,1.1,.5)
  for(const h of [14,61.5,82.7])rounded(p,'nickel',steel,0,h,29,80,1.65,3,.69)
  for(const x of [-32,32]){
    turn(p,'nickel',steel,x,54,29,[[0,0],[4.2,0],[4.2,.95],[3.15,1.43],[2.05,2.51],[2.03,6.35],[3,7.25],[3.04,8.56],[2.42,9.58],[0,9.58]],1,1,1,Math.PI/2)
  }
  const post=[[0,-37],[1.87,-36.6],[2.48,-35.9],[2.48,-35],[2.94,-34.8],[2.94,-29.2],[2.64,-28.9],[2.46,-28.6],[2.46,-27.9],[2,-27.6]]
  turn(p,'brushed',brass,0,54,37,[...post,...post.map(([r,y])=>[r,-y]).reverse()],1,1,1,0,0,Math.PI/2)
  for(const x of [-35,-29,29,35])rod(p,'nickel',steel,[x-.44,54,37],[x+.44,54,37],6.05)
  for(let i=-11;i<=11;i++)rounded(p,'blackiron',0x171714,i*3.1,8.5,26,1.75,5.3,1.5,.7)
}

export function range(a,p){
  cookMetals(a.surfaces)
  const hoodLight=extractor(a,p)
  const {rounded,beam}=a
  rounded(p,'blackiron',iron,0,44-counterLift/2,-3,81.7,81+counterLift,58,2.1)
  for(const x of [-35,35])for(const z of [-20,20])beam(p,'iron',iron,x,4-counterLift,z,7,8,6)
  // A warming drawer fills the space beneath the oven; the knobs and burner
  // rings keep their actual diameters as the chassis grows.
  rounded(p,'japan',0x333431,0,3-counterLift/2,26,79,counterLift-2,7,1.6)
  rounded(p,'nickel',steel,0,-3,30,42,2.6,2.4,1.1)
  rounded(p,'nickel',steel,0,83,-.5,81.8,3.4,60,1.27)
  rounded(p,'japan',0x373733,0,84,-.5,79.8,1.7,58,.54)
  for(const u of sides){
    rounded(p,'blackiron',iron,u*39,87.5,0,2.8,5.3,57.5,.75)
    rounded(p,'blackiron',iron,0,87.5,u*27.9,80,5.3,2.45,.69)
    rounded(p,'blackiron',iron,u*17.5,87.4,0,2.5,5.3,54,.74)
    rounded(p,'blackiron',iron,u*28.4,87.4,0,21,5.3,2.4,.66)
    for(const s of sides)burner(a,p,28*u,13.6*s,10.1,false)
  }
  burner(a,p,0,0,16,true)
  oven(a,p)
  controls(a,p)
  const fire=group(p,0,87.5,0)
  fire.name='Burner jets'
  a.surfaces.flame=new T.MeshBasicMaterial()
  const jet=new T.ConeGeometry(1.13,3.6,8)
  for(let i=0;i<32;i++){
    const t=i*tau/32
    a.piece(fire,jet,'flame',i%4?0x59c3ff:0xbedbff,10.9*Math.cos(t),1.38,10.9*Math.sin(t),1,1,1)
  }
  const light=new T.PointLight(0x69caff,900,48)
  light.userData.appliance=true
  light.position.set(0,1,12)
  fire.add(light)
  fire.visible=false
  const index=group(p,0,72,37.1)
  index.name='Centre burner setting'
  rounded(index,'nickel',0xebd3a6,0,2,0,.82,2.76,.44,.21)
  return (on,state)=>{
    fire.visible=!!on
    index.rotation.z=on?-.94:0
    hoodLight(on,state)
  }
}
