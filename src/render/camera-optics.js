import * as T from '/three/three.module.js'
import {assembly,attach,cap,consolidate,flutes,plate,ring,turned} from './camera-hardware.js'
import {coatedGlass} from './camera-finish.js'
import {lensScale,seatShadow} from './camera-engraving.js'

function element(parent,r,z,sag){
  const curve=Array.from({length:19},(_,i)=>{
    const t=1-i/18
    return [t*r,sag*(1-t*t)]
  })
  return turned(parent,coatedGlass(r),curve,0,0,z,128)
}

// Nine overlapping blades leave a real pupil looking into the dark chamber.
function diaphragm(barrel,m){
  const iris=assembly(barrel,'Iris',0,0,24)
  const blade=new T.Shape()
  blade.moveTo(-3,7.8)
  blade.quadraticCurveTo(5,9,14,3)
  blade.lineTo(21,7)
  blade.lineTo(9,22)
  blade.lineTo(-10,19)
  blade.quadraticCurveTo(-7,12,-3,7.8)
  for(let i=0;i<9;i++){
    const part=attach(iris,new T.ShapeGeometry(blade),i%3?m.blue:m.lacquer,0,0,i*.018)
    part.rotation.z=i*2*Math.PI/9
  }
  consolidate(iris)
  return iris
}

export function optics(face,m){
  seatShadow(face,6,-7,17.54,34,3.1)
  const barrel=assembly(face,'35 mm · f/2.8',6,-7,17.45)
  const collar=(finish,r,h,z,bore=20.8,b=.32)=>ring(barrel,finish,r,bore,h,0,0,z,b)
  // Mount, aperture detents, the bronze depth scale and rubber focus grip.
  collar(m.black,35,1.7,0)
  collar(m.nickel,34.2,2,1.6)
  collar(m.black,33.6,6.8,3.5)
  flutes(barrel,m.blue,34.25,4.1,5.4,120,.71)
  collar(m.brass,33.5,.8,10.25)
  collar(m.lacquer,32.5,6.1,11)
  collar(m.nickel,33.2,.85,17)
  for(let i=0;i<64;i++){
    const a=i*Math.PI/32
    const mark=plate(barrel,!i?m.red:m.nickel,.45,.26,i%4?1.45:3.65,-32.52*Math.sin(a),32.52*Math.cos(a),i%4?15.8:14.7,.08,.04)
    mark.rotation.z=a
  }
  collar(m.black,33,12.3,17.8)
  flutes(barrel,m.rubber,33.85,18.55,10.8,88,1)
  collar(m.blue,33.65,1.2,29.43)
  collar(m.brass,32.96,.64,30.65)
  collar(m.black,32.5,4.25,31.25)
  collar(m.steel,32.02,1.05,35.43)
  collar(m.lacquer,31.1,.6,36.44,23.5)
  collar(m.bronze,30.16,.29,37,29.79)
  lensScale(barrel,37.11)

  // Retaining threads, baffled throat, rear group, iris and convex front.
  for(let i=0;i<4;i++)collar(m.black,23.6-i*.63,.81,36.4-i*.78,22.85-i*.63,.18)
  collar(m.blue,21.72,4,30.3,20.45)
  collar(m.black,21,6.6,24.16,18.85)
  for(let i=0;i<5;i++)collar(m.lacquer,19.3,.67,25+i*1.09,17.96)
  cap(barrel,new T.MeshBasicMaterial({color:0x020309}),21,18,0,0,0)
  element(barrel,16,18,3.1)
  const iris=diaphragm(barrel,m)
  element(barrel,20.62,30.8,4.3)
  consolidate(barrel)
  return iris
}
