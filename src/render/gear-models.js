import * as T from '/three/three.module.js'
import {batchParts,joint,mesh,oval,seam,topology} from './sculpt.js'
import {locate} from './estate-craft.js'
import {timberForms} from './estate-surfaces.js'
import {batchFurniture} from './estate-batches.js'
import {hooks,pegSpacing,pegYaw} from '../core/coat-hooks.js'
import {foldingFrame,runoff} from './gear-canopy.js'
import {torchShadow} from './torch-shadow.js'

const tau=2*Math.PI
export function waxed(surfaces,color){
  const {map,normalMap=null,roughnessMap=null,bumpMap=null}=surfaces.linen
  return new T.MeshStandardMaterial({map,normalMap,roughnessMap,bumpMap,bumpScale:.08,normalScale:new T.Vector2(.31,.31),
    color,roughness:.62,side:T.DoubleSide})
}

// Preserve the weave across a curved panel and along both sides of the hem.
export function sheet(parent,material,columns,rows,point,u=1,v=1){
  const xyz=[],uv=[],tri=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const k=j*(columns+1)+i
    xyz.push(...point(i/columns,j))
    uv.push(i/columns*u,j/rows*v)
    if(i&&j)tri.push(k-columns-2,k-columns-1,k,k,k-1,k-columns-2)
  }
  const geo=topology(xyz,tri)
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return mesh(parent,geo,material)
}
function turn(node,mat,profile,steps=20){
  return mesh(node,new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),steps),mat)
}

export function coatRack({scene,surfaces}){
  const frame=locate(joint(scene),...hooks.raincoat)
  frame.rotation.y=pegYaw
  frame.name='oak hall stand'
  const oak=surfaces.wood.clone()
  oak.color.set(0xcf9868).multiplyScalar(1.95)
  const brass=new T.MeshStandardMaterial({color:0xc7954c,metalness:.58,roughness:.38})
  const board=timberForms()
  let grain=0
  function bar(x,y,z,w,h,d){
    const timber=mesh(frame,board(w,h,d,grain++),oak,x,y,z)
    timber.scale.set(w,h,d)
    return timber
  }
  for(const s of [-1,1]){
    bar(s*34,5,-9,15,10,30)
    bar(s*34,100,-12,10,191,10)
    bar(s*20,56,-12,8,62,8).rotation.z=-s*.49
    oval(frame,brass,s*34,202,-12,6,8,6)
  }
  bar(0,28,-12,65,8,7)
  bar(0,181,-12,134,21,9)
  bar(0,194,-12,142,6,15)
  for(const x of [-pegSpacing,0,pegSpacing]){
    oval(frame,brass,x,182,-7,5,7,1.5)
    seam(frame,brass,1.5,[[x,184,-7],[x,179,0],[x,178,6],[x,185,11]])
    oval(frame,brass,x,186,11,2.1,2.1,2.1)
  }
  batchParts(frame)
  batchFurniture([{root:frame}])
}

export function walkingUmbrella({scene,surfaces}){
  const root=joint(scene),frame=joint(root),open=joint(frame),strap=joint(frame)
  const braces=joint(frame),runner=joint(frame)
  open.name='folding canopy'
  root.name='walking umbrella'
  const steel=new T.MeshStandardMaterial({color:0x565756,roughness:.32,metalness:.69})
  const ferrule=new T.MeshStandardMaterial({color:0xc59553,roughness:.32,metalness:.55})
  const canopy=waxed(surfaces,0x3c7171)
  const cord=new T.MeshStandardMaterial({color:0x81a494,roughness:.65})
  const handle=surfaces.wood.clone()
  handle.color.set(0xc89156)
  turn(frame,steel,[[3,1.2],[112,1.2],[117,.9],[118,0]])
  turn(frame,ferrule,[[6,2.8],[11,2.8],[12,1.36]])
  seam(frame,handle,2.65,[[0,8,0],[0,-8,0],[-2,-13,0],[-7,-15,0],[-12,-12,0],[-13,-7,0]])
  oval(frame,ferrule,-13,-7,0,2.7,2.8,2.7)
  turn(runner,steel,[[61,1.4],[61,2],[69,2],[70,3.2],[72,3.2],[72,1.2]])
  const panels=8
  const point=(u,t)=>{
    const arc=Math.sin((u*panels%1)*Math.PI),r=.65+(79-5.5*arc*t)*t
    const y=110-21*t*t-11*t**5-5.1*arc*t*(1.3-t)
    return [r*Math.sin(tau*u),y,r*Math.cos(tau*u)]
  }
  sheet(open,canopy,panels*9,12,(u,j)=>point(u,j/12),5,2)
  for(let i=0;i<panels;i++){
    const line=Array.from({length:8},(_,k)=>point(i/panels,k/7))
    seam(open,steel,.61,line.map(([x,y,z])=>[x,y-.62,z]))
    seam(open,cord,.26,line)
    const [x,y,z]=point(i/panels,.49)
    seam(braces,steel,.46,[[0,70,0],[x/2,34+y/2,z/2],[x,y-1,z]])
    oval(open,ferrule,...line[7],1.05,1.05,1.05)
    seam(open,cord,.53,Array.from({length:6},(_,k)=>point((i+k/5)/panels,1)))
  }
  turn(frame,ferrule,[[108,4],[111,3.7],[112,1.3]])
  turn(strap,steel,[[40,7.7],[47,7.7]])
  oval(strap,ferrule,0,44,7.45,1.5,1.5,.65)
  batchParts(root)
  const deploy=foldingFrame(open,braces,runner,strap,canopy)
  const drip=runoff(frame,point)
  return {root,frame,deploy,drip}
}

export function fieldTorch({scene,surfaces}){
  const root=joint(scene),housing=joint(root)
  root.name='field torch'
  housing.rotation.x=Math.PI/2
  const rubber=new T.MeshStandardMaterial({color:0x282d2c,roughness:.78})
  const metal=new T.MeshStandardMaterial({color:0x7f8270,metalness:.58,roughness:.42})
  const brass=new T.MeshStandardMaterial({color:0xc4964a,metalness:.62,roughness:.36})
  const lens=new T.MeshStandardMaterial({color:0xbbcbcf,emissive:0xfff0c9,emissiveIntensity:0,roughness:.13})
  turn(housing,metal,[[-16,0],[-16,3.9],[-14,4.1],[-12,3.6],[7,3.6],[12,5.8],[17,5.8],[17,5],[12,1.2],[12,0]])
  turn(housing,rubber,[[-12,3.74],[-11,4.05],[3,4.05],[4,3.74]])
  for(let i=-10;i<=2;i+=2)turn(housing,rubber,[[i-.4,3.95],[i,4.31],[i+.4,3.95]])
  for(const i of [12,14,16])turn(housing,brass,[[i-.5,5.72],[i,6],[i+.5,5.72]])
  oval(housing,lens,0,16.5,0,5,.6,5)
  oval(housing,brass,0,6,-3.4,2.2,2.5,1.4)
  const loop=joint(root)
  seam(loop,rubber,.73,[[0,0,-15],[-3,0,-33],[-1,0,-42],[3,0,-39],[4,0,-29],[1,0,-15]])
  const lamp=new T.SpotLight(0xffedcc,0,950,.30,.72,2)
  lamp.name='field torch beam'
  scene.add(lamp,lamp.target)
  const illuminate=torchShadow(scene,surfaces.plaster,lamp)
  const bulb=new T.Vector3(),aim=new T.Vector3()
  function light(on){
    lens.emissiveIntensity=on?3.7:0
    if(!on)return illuminate(false)
    root.updateWorldMatrix(true,false)
    lamp.position.copy(bulb.set(0,0,18).applyMatrix4(root.matrixWorld))
    lamp.target.position.copy(aim.set(0,0,730).applyMatrix4(root.matrixWorld))
    illuminate(true)
  }
  batchParts(root)
  return {root,loop,light}
}
