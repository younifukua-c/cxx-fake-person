import * as T from '/three/three.module.js'
import {noise,group} from './garden-craft.js'
import {hasHens} from '../core/animal-needs.js'
import {surface} from './estate-surfaces.js'
import {frayedHay} from './hay-roll.js'
import {manger,hayPortions,kernels,scattered,feedStatus} from '../core/livestock.js'

const ochres=[0xd4ab63,0xcfa762,0x918040,0xab8847,0xe1c276,0x9a873f]
function batch(parent,geometry,n,roughness=.86){
  const material=new T.MeshStandardMaterial({roughness})
  const mesh=new T.InstancedMesh(geometry,material,n)
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

// Split tips and bent stalks in a batch per bundle. At the manger the
// front and outer wisps disappear first, leaving the last bite at the lips.
const stemsPerBite=140
export const bundleScale=.39
function bundle(parent,held){
  const rng=noise(2488)
  const stalk=new T.CylinderGeometry(.07,.29,1,3,5,true)
  const p=stalk.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    p.setX(i,p.getX(i)+4*y*y+.17*Math.sin(10*y))
    p.setZ(i,p.getZ(i)+.2*Math.cos(y*11))
  }
  stalk.computeVertexNormals()
  const stems=batch(parent,stalk,held?1150:stemsPerBite*hayPortions)
  const part=new T.Object3D()
  for(let i=0;i<stems.count;i++){
    const a=rng()*2*Math.PI,r=Math.sqrt(rng())
    if(held){
      part.position.set((rng()-.5)*26,Math.cos(a)*32*r,Math.sin(a)*37*r)
      part.rotation.set(rng()*6.28,(rng()-.5)*.15,(rng()<.5?-1:1)*Math.PI/2+(rng()-.5)*.13,'ZYX')
      part.scale.set(2.5,101+rng()*50,2.7)
    }else{
      const bite=Math.floor(i/stemsPerBite)
      const spread=Math.sqrt(bite/hayPortions)
      // Keep the first (last consumed) bunch centred inside the muzzle sweep.
      const cx=16*spread*Math.sin(bite*2.4),cz=11*spread*Math.cos(bite*2.4)
      const level=1.5+(1-r*r)*(7+rng()*6)+bite*.98
      part.position.set(cx+Math.cos(a)*12*r,level,cz+Math.sin(a)*10*r)
      part.rotation.set(1.34+rng()*.35,bite*2.4+rng()*1.26,rng()*.7,'YXZ')
      part.scale.set(1.32,13+rng()*16,1.14)
    }
    part.updateMatrix()
    stems.setMatrixAt(i,part.matrix)
    stems.setColorAt(i,new T.Color(ochres[i%ochres.length]).multiplyScalar(.32+rng()*.52))
  }
  stems.computeBoundingSphere()
  return stems
}

function corn(parent,inBowl){
  const rng=noise(5488)
  const kernel=new T.SphereGeometry(.5,10,6)
  const p=kernel.attributes.position
  for(let i=0;i<p.count;i++){
    const taper=1+.41*p.getZ(i)
    p.setX(i,p.getX(i)*taper)
    p.setY(i,p.getY(i)*taper-.052*Math.exp(-160*(p.getX(i)**2)))
  }
  kernel.computeVertexNormals()
  const grains=batch(parent,kernel,inBowl?183:kernels.length,.73)
  const part=new T.Object3D()
  for(let i=0;i<grains.count;i++){
    if(inBowl){
      const a=i*2.4,r=Math.sqrt((i+.1)/grains.count)
      part.position.set(37*r*Math.sin(a),17-r*r*7+rng()*2,37*r*Math.cos(a))
      part.scale.set(5.1,4.9,7)
    }else{
      const {x,z}=kernels[i]
      part.position.set(x,3.78,z)
      part.scale.set(2.13,1.71,2.84)
    }
    part.rotation.set(rng()*.43,6.28*rng(),rng()*.63,'YXZ')
    part.updateMatrix()
    grains.setMatrixAt(i,part.matrix)
    grains.setColorAt(i,new T.Color([0xf5bc43,0xe69929,0xde8731,0xffda72][i%4]))
  }
  grains.computeBoundingSphere()
  return grains
}

// Rig-local units. Each object is centred between the hands and re-used
// by the wearer, independently of the world-space batch in the pen.
export function heldFeed(parent,kind){
  const root=group(parent)
  root.name='Carry '+kind
  if(kind==='hay'){
    bundle(root,true)
    frayedHay(root,true)
    const tie=new T.TorusGeometry(35,2.3,6,32)
    const fibre=new T.MeshStandardMaterial({color:0xa8763d,roughness:.95})
    for(const x of [-39,39]){
      const band=new T.Mesh(tie,fibre)
      band.rotation.y=Math.PI/2
      band.scale.y=.91
      band.position.x=x
      band.receiveShadow=band.castShadow=true
      root.add(band)
    }
  }else if(kind==='grain'){
    const outline=[[0,-17],[20,-17],[25,-16],[35,-8],[42,6],[43,13],
      [42,15],[39,15],[38,12],[36,4],[28,-5],[16,-10],[0,-10]]
    const wood=surface('oak',{rough:.78,normal:.78})
    const scoop=new T.Mesh(new T.LatheGeometry(outline.map(([x,y])=>new T.Vector2(x,y)),40),wood)
    scoop.receiveShadow=scoop.castShadow=true
    root.add(scoop)
    corn(root,true)
  }
  return root
}

function nest(a,pen){
  const basket=group(pen,-207,57,166)
  basket.name='Hen nest'
  const rng=noise(4719)
  a.beam(basket,'wood',0x715438,0,0,0,80,5,44)
  for(const k of [-1,1]){
    a.beam(basket,'wood',0x826144,k*38,10,0,4,20,44)
    a.beam(basket,'wood',0x936438,0,5,k*20,75,10,4)
    a.rod(basket,'iron',0x604f40,[k*30,-1,14],[k*30,-24,-20],3)
  }
  for(let i=0;i<118;i++){
    const t=6.28*rng(),r=.37+rng()*.57
    a.beam(basket,'straw',ochres[i%6],30*r*Math.sin(t),6+6*r*r,16*r*Math.cos(t),
      7+13*rng(),1,1,0,t,rng()-.5)
  }
  const eggs=group(basket)
  eggs.name='Nest eggs'
  const shell=eggShell()
  for(const [x,z,color] of [[-13,0,0xe4bf93],[-3,3,0xffecd6],[8,-4,0xdea375],[16,4,0xf1c893]]){
    a.piece(eggs,shell,'matte',color,x,12,z,8,11,8,1.04,rng()*4,.3)
  }
  return eggs
}

export function eggShell(){
  const shell=new T.SphereGeometry(.5,28,24)
  const p=shell.attributes.position
  for(let i=0;i<p.count;i++){
    const s=1-.3*p.getY(i)
    p.setXYZ(i,p.getX(i)*s,p.getY(i),p.getZ(i)*s)
  }
  shell.computeVertexNormals()
  return shell
}

// Pen-local ballistics, at the estate's 125 units per metre. Sample by
// elapsed time so loading during the toss recreates the same scattering.
function fallingFeed(hay,grain){
  const matrix=new T.Matrix4()
  const rise=(t,duration)=>.5*9.81*125*duration**2*t*(1-t)
  let settled=true,previous=kernels
  // Enclose the release point as well as the patch on the ground.
  grain.boundingSphere.expandByPoint(new T.Vector3(82,162,155))
  return ({hayTime,grainTime},pattern)=>{
    if(hayTime!=null){
      const t=Math.min(1,hayTime/.54),s=1-t
      hay.position.set((-70-manger.x)*s,116*s+rise(t,.54),(148-manger.z)*s)
      hay.rotation.x=-.33*s
      hay.scale.set(.44+.56*t,.86+.14*t,.46+.54*t)
    }
    if(grainTime==null||settled&&grainTime>.74&&pattern===previous)return
    previous=pattern
    for(const [i,k] of pattern.entries()){
      const duration=.51+.12*((i*13)%31)/30
      const t=Math.min(1,grainTime/duration)
      const x=(1-t)*(82+Math.sin(i)*5)+t*k.x
      const z=(1-t)*(153+Math.cos(i)*5)+t*k.z
      const bounce=Math.max(0,Math.min(1,(grainTime-duration)/.105))
      const y=(1-t)*130+3.78*t+rise(t,duration)+rise(bounce,.105)
      grain.getMatrixAt(i,matrix)
      matrix.setPosition(x,y,z)
      grain.setMatrixAt(i,matrix)
    }
    grain.instanceMatrix.needsUpdate=true
    settled=grainTime>=.74
  }
}

export function feedingPlaces(a,pen){
  const cradle=group(pen,manger.x,6,manger.z)
  cradle.name='Cattle manger'
  a.shade(cradle,0,0,144,114,-2)
  a.beam(cradle,'wood',0x906942,0,-1,0,88,3,65)
  for(const s of [-1,1]){
    a.beam(cradle,'wood',0x856344,0,4,s*32,91,11,3,s*.19)
    a.beam(cradle,'wood',0x94663e,s*43,6,0,4,14,66,0,0,-s*.17)
    for(const x of [-39,39])a.rod(cradle,'iron',0x544330,[x,4,s*32],[x,4,s*35],2)
  }
  // Dedicated parents keep the two dynamic batches out of the static
  // fittings merger. Only draw counts change while a meal is being eaten.
  const hay=bundle(group(cradle),false)
  const grain=corn(group(pen),false)
  const toss=fallingFeed(hay,grain)
  const eggs=nest(a,pen)
  hay.name='Manger hay'
  grain.name='Scattered kernels'
  return life=>{
    const meal=feedStatus(life,life.plan?.day)
    hay.visible=meal.hay>0
    hay.count=stemsPerBite*meal.hay
    grain.visible=meal.grain>0
    grain.count=meal.grain
    toss(meal,scattered(life))
    eggs.visible=hasHens(life)&&!life.plan?.chores?.eggs
    return meal
  }
}
