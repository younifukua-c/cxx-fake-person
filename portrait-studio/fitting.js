import * as T from '/three/three.module.js'
import {bindBody} from './fitting-shape.js'
import {trainingKit,followSpine} from './training-kit.js'
import {rays} from './hands.js'
import {palmSurface} from './palm-surface.js'
import {fingerPads} from './finger-pads.js'
import {skinGrade,surfaces} from './dermis.js'

import {neckJoin} from './neck-join.js'

export async function fitting(actor){
 const response=await fetch('/cache/fit.json')
 if(!response.ok)throw Error('缺少本机身体数据，请生成体型缓存')
 const data=await response.json()
 if(data.source.length!==32334||data.edge.length!==92||data.index.length!==182448)throw Error('不匹配的身体模型')
 const {shape,local}=bindBody(data)
 const indices=data.index.slice(),tailor=[]
 for(let k=0;k<data.xyz.length;k+=3){
   const [x,y,z]=[data.xyz[k],data.xyz[k+1],data.xyz[k+2]]
   const cuff=Math.abs(x)>30?local[k+1]/6.25-3:30
   tailor.push(x,y,z,cuff)
 }
 const geo=new T.BufferGeometry(),count=tailor.length/4
 const positions=new T.BufferAttribute(new Float32Array(count*3),3)
 const uv=new Float32Array(count*2)
 uv.set(data.uv)
 geo.setIndex(indices)
 geo.setAttribute('position',positions)
 geo.setAttribute('uv',new T.BufferAttribute(uv,2))
 geo.setAttribute('tailor',new T.Float32BufferAttribute(tailor,4))
 const mat=trainingKit(actor.bodyMaps)
 const print=palmSurface(geo,mat,local,rays,0,data.xyz)
 const pads=fingerPads(geo)
 const model=new T.Mesh(pads.geometry,mat)
 model.name='MetaHuman • LOD0 • 体型素模'
 model.castShadow=model.receiveShadow=true
 const neck=actor.head.parent,spine=neck.parent,pelvis=spine.parent
 const move=followSpine(model,spine)
 const join=neckJoin(actor,data,model,mat.color)
 pelvis.add(model)
 actor.hairFit.training=model
 // Reunite the two normals on each duplicated UV seam.
 const refs=new Map(),pairs=[]
 for(const [i,id] of data.source.entries()){
   if(refs.has(id))pairs.push([refs.get(id),i])
   else refs.set(id,i)
 }
 const hand=new T.Vector3()
 function apply(v,parts){
   print.update(v.palmSeed,v.handAge)
   shape(v,positions)
   positions.needsUpdate=true
   geo.computeVertexNormals()
   const n=geo.attributes.normal,normal=new T.Vector3(),other=new T.Vector3()
   for(const [a,b] of pairs){
     normal.fromBufferAttribute(n,a).add(other.fromBufferAttribute(n,b)).normalize()
     for(const i of [a,b])n.setXYZ(i,normal.x,normal.y,normal.z)
   }
   join.apply(geo,v)
   pads.update()
   const strength=surfaces[parts.texture][0]*(1+.7*v.handAge)*(1+.53*v.normal)
   mat.normalScale.set(strength,-strength)
   mat.userData.tone.value=2**(.9*v.handTone)
   mat.color.setRGB(...skinGrade(parts,v).rgb)
   mat.roughness=1+.41*v.rough
   hand.set(0,0,0)
   let total=0
   for(const [i] of data.digits)if(data.xyz[3*i]<0){
     hand.add(other.fromBufferAttribute(positions,i))
     total++
   }
   hand.divideScalar(total)
 }
 function pose(){
   if(model.visible)move()
   join.roots()
 }
 function visible(on){
   model.visible=on
   join.visible(on)
   actor.face.userData.turtleneck.value=+on
   for(const part of pelvis.children)if(part!==model&&part!==spine)part.visible=!on
   // The pose driver resets shirt and coat visibility each frame.
   for(const part of spine.children)if(part!==neck){
     part.traverse(child=>child.layers.set(on?2:0))
   }
 }
 const closeup=part=>model.localToWorld(new T.Vector3().fromBufferAttribute(positions,print[part]))
 return {apply,visible,model,pose,closeup,hand:()=>model.localToWorld(hand.clone())}
}
