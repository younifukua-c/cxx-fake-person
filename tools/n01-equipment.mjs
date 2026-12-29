// Original local meshes in centimetres. +Z faces the user before UE axis conversion.
// Only used during asset authoring. No input, inventory or behaviour belongs here.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {readingDesk,peripherals} from './n01-desk.mjs'

const enamel=246,chrome=252,iron=71,glass=259,brass=247,oak=11,walnut=302
function model(save,key,shape){
  const root=new T.Group()
  function add(material,geo,x,y,z,angle=0){
    const mesh=new T.Mesh(geo)
    mesh.userData.slot=material
    mesh.position.set(x,y,z)
    mesh.rotation.x=angle
    root.add(mesh)
    return mesh
  }
  function slab(material,x,y,z,w,h,d,r=.2,segments=2){
    return add(material,new RoundedBoxGeometry(w,h,d,segments,r),x,y,z)
  }
  function turn(material,x,y,z,profile,angle=Math.PI/2,steps=48){
    return add(material,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),steps),x,y,z,angle)
  }
  function tube(material,points,r){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    return add(material,new T.TubeGeometry(curve,32,r,12),0,0,0)
  }
  shape({slab,turn,add,tube})
  save(key,root)
}

function laundry({slab,turn,add},dryer){
  for(const x of [-23,23])for(const z of [-23,23])turn(iron,x,0,z,[[0,0],[2.7,0],[2.7,1.7],[0,1.7]],0,16)
  slab(enamel,0,42,0,58.4,81,55,1.3)
  slab(enamel,0,83.45,0,59.2,2.1,55.6,.6)
  slab(chrome,0,76.5,27.6,57.3,11,.6,.25)
  slab(enamel,-18.3,76.5,28.1,19,10.1,1.4,.45)
  slab(iron,-18.3,75.1,28.85,14,2,.4,.19)
  slab(enamel,-18.3,76.1,29,16.8,.9,1.5,.31)
  turn(iron,-2,76.5,28,[[0,0],[4,0],[3.8,.65],[0,.7]])
  turn(enamel,-2,76.5,28.6,[[0,0],[3.45,0],[3.35,2.1],[3.2,2.4],[0,2.5]])
  for(let j=-5;j<=5;j++){
    const t=j*.47
    slab(iron,-2+4.48*Math.sin(t),76.5+4.48*Math.cos(t),28,.15,.5,.1,.03,1).rotation.z=-t
  }
  slab(iron,-2,79,31.1,.24,1,.15,.06)
  slab(glass,15.7,77.9,28.1,19.8,5.2,.9,.35)
  for(let j=0;j<5;j++)slab(j===4?249:enamel,8+j*3.9,73.55,28.3,2.9,1.45,1,.3)
  // Recessed porthole with a separate gasket, turned frame and convex smoked insert.
  const y=40.3
  turn(chrome,0,y,27.45,[[19,.1],[22,.1],[22.6,.52],[22.4,1.13],[21.8,1.8],[19,2.1],[18.5,1.3],[19,.1]],Math.PI/2,80)
  turn(dryer?chrome:enamel,0,y,28,[[15.3,.3],[21.5,.7],[21.2,1.6],[20.6,2.4],[18.5,3.2],[16.1,3.3],[15.3,2.8],[15.3,.3]],Math.PI/2,80)
  turn(iron,0,y,28,[[13.5,.6],[15.7,.6],[15.6,2.7],[14.6,3.2],[13.5,2.2],[13.5,.6]],Math.PI/2,80)
  turn(glass,0,y,28,[[0,1],[14.3,1],[14.1,2.4],[12,2.85],[8,3.35],[0,3.68]],Math.PI/2,80)
  add(chrome,new T.TorusGeometry(12.7,.24,8,58,1.43),0,y,30.84).rotation.z=.64
  slab(iron,19.35,y,30,2.6,11.4,1.2,.55)
  slab(chrome,20.35,y,30.9,1.5,10.4,1.31,.63)
  if(dryer)for(let j=0;j<6;j++)slab(iron,-13,6+j*1.26,27.55,24,.55,.43,.19)
  else turn(chrome,20,10,27.4,[[0,0],[5.6,0],[5.6,.36],[5.4,.52],[0,.52]])
}

function shower({slab,turn,tube}){
  slab(enamel,0,3.5,0,116,7,116,2.5)
  for(const side of [-1,1]){
    slab(enamel,54*side,8.2,0,8,4,116,1.3)
    slab(enamel,0,8.2,54*side,102,4,8,1.3)
  }
  turn(chrome,0,7,-30,[[0,0],[6,0],[5.8,.39],[0,.39]],0)
  for(let j=-2;j<=2;j++)slab(iron,j*1.6,7.4,-30,.52,.16,7.7-Math.abs(j),.07)
  tube(chrome,[[0,108,-54],[0,203,-54],[0,211,-53],[0,215,-49],[0,216,-42],[0,216,-23],[0,212,-20]],1.31)
  for(const y of [110,193]){
    turn(brass,0,y,-58,[[0,0],[3,0],[2.8,1],[1.8,1],[1.6,4],[0,4]])
  }
  turn(chrome,0,208,-20,[[0,0],[10,0],[10,1.4],[8,2],[2.5,3],[2,5],[0,5]],0)
  for(const [r,n] of [[3,10],[5.6,16],[8.1,24]])for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n
    turn(iron,r*Math.cos(a),207.6,-20+r*Math.sin(a),[[0,0],[.23,0],[.23,.51],[0,.51]],0,8)
  }
  slab(chrome,0,108,-52,28,5.1,6,1.9)
  for(const s of [-1,1]){
    turn(s<0?248:249,10*s,108,-50,[[0,0],[2,0],[2,2],[0,2]])
    tube(chrome,[[10*s,108,-48],[13*s,108,-47],[17*s,108,-47]],.85)
  }
}

function board({slab,turn}){
  slab(oak,0,48,0,139,96,2.8,.7)
  slab(10,0,48,1.4,132,89,1,.4)
  for(const s of [-1,1]){
    slab(walnut,67.45*s,48,1.6,3.8,96,2.1,.42)
    slab(walnut,0,48+46.1*s,1.6,131.5,3.8,2.1,.42)
  }
  for(const [x,y,slot] of [[-58,85,248],[-55,85,247],[-52,85,249],[57,84,255]]){
    turn(slot,x,y,1.85,[[0,0],[.4,0],[.27,.65],[.48,1],[.47,1.3],[0,1.39]],Math.PI/2,16)
  }
}

export function equipment(save){
  const make=(key,shape)=>model(save,key,shape)
  make('Washer',kit=>laundry(kit,false))
  make('Dryer',kit=>laundry(kit,true))
  make('MixerTray',shower)
  make('Pinboard',board)
  make('WritingDesk',readingDesk)
  peripherals(make)
}
