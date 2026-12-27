import * as T from '/three/three.module.js'
import {depth} from '../core/gait.js'
import {feet} from '../core/walk-plane.js'
import {cleaningRack,rackCenter,rackYaw} from '../core/house-stations.js'

const v=(...xyz)=>new T.Vector3(...xyz)
const up=v(0,1,0),wood=0x99613a,brass=0xac783e,iron=0x393633

// Fine broom corn, cotton yarn and the ferrule bands share a single
// instanced draw for each rigid part. No camera-facing cards.
function rods(parent,draw,metalness=0){
  const rods=[]
  draw((a,b,r,tint)=>rods.push([v(...a),v(...b),r,tint]))
  const mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,10),
    new T.MeshStandardMaterial({metalness,roughness:.74-metalness*.3}),rods.length)
  mesh.castShadow=mesh.receiveShadow=true
  for(const [i,[a,b,r,tint]] of rods.entries()){
    const direction=b.clone().sub(a)
    const rotation=new T.Quaternion().setFromUnitVectors(up,direction.clone().normalize())
    mesh.setMatrixAt(i,new T.Matrix4().compose(a.lerp(b,.5),rotation,v(r,direction.length(),r)))
    mesh.setColorAt(i,new T.Color(tint))
  }
  parent.add(mesh)
}

function corn(bar){
  for(let i=0;i<59;i++){
    const x=(i%20-9.5)*1.89,z=Math.floor(i/20)*2.1-2
    const color=[0xb88849,0x967247,0xcf9c61,0xa67d43,0x81572c][i%5]
    bar([x,1+.31*Math.sin(5*i),z*1.6],[x*.27,23,z*.88],1.28,color)
  }
  for(const h of [13,15,20])for(const z of [-1,1]){
    const x=20-.64*h
    bar([-x,h,z*3.1],[x,h,z*3.1],.77,0x643e28)
  }
}
function yarn(bar){
  for(let i=0;i<44;i++){
    const x=Math.cos(i*2.4),z=Math.sin(i*2.4)
    const radius=12+7*Math.cos(5*i),tint=[0xa5987f,0xb9aa90,0x998b73,0xd0c4aa][i%4]
    const knot=[x*9,3,z*7]
    bar([x*5,15,z*4],knot,1.73,tint)
    bar(knot,[x*radius,1.94+Math.abs(x),z*radius*.83],1.76,tint)
  }
}

export function cleaningTool(parent,id){
  const group=new T.Group(),head=new T.Group(),shaft=new T.Group()
  group.name='Household '+id
  parent.add(group)
  group.add(head,shaft)
  const height=id==='mop'?14:22
  shaft.position.y=height
  rods(head,id==='mop'?yarn:corn)
  rods(shaft,bar=>{
    bar([0,0,0],[0,151,0],1.86,wood)
    bar([0,-1,0],[0,5,0],id==='mop'?5.8:4.2,iron)
    for(const y of [1,5,7,147,151])bar([0,y,0],[0,y+.83,0],y<7?4.45:2.25,brass)
    for(const y of [84,115])bar([0,y,0],[0,y+17,0],2.06,0x774327)
  },.16)
  return {group,head,shaft,height}
}

export function cleaningTools(scene){
  const result={}
  const frame=new T.Group()
  frame.name='Cleaning stand'
  frame.position.set(rackCenter[0],0,rackCenter[1]/depth)
  frame.rotation.y=rackYaw
  scene.add(frame)
  rods(frame,bar=>{
    for(const z of [-39,39]){
      bar([-15,2.5,z],[14,2.5,z],2.5,iron)
      bar([8,0,z],[8,141,z],2.5,iron)
      bar([8,140,z],[8,143,z],3,brass)
    }
    for(const h of [7,121,134])bar([8,h,39],[8,h,-39],3,wood)
    for(const z of [-30,-22,22,30])bar([8,125,z],[-10,125,z],1.1,brass)
  },.34)
  for(const id of Object.keys(cleaningRack))result[id]=cleaningTool(scene,id)
  return life=>{
    for(const [id,{group}] of Object.entries(result)){
      const state=life.housekeeping?.tools[id]
      group.visible=!state?.holder&&!state?.placed
      if(!group.visible)continue
      const [x,y]=state?.at??cleaningRack[id].at
      group.position.set(x,0,feet({x,y,zone:'hall'})/depth)
      group.rotation.set(0,rackYaw-Math.PI/2,0)
      if(state?.at){
        group.position.y=6
        group.rotation.set(Math.PI*.5,state.yaw??0,0,'YXZ')
      }
    }
  }
}
