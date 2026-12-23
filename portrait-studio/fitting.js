import * as T from '/three/three.module.js'
import {bindBody} from './fitting-shape.js'
import {trainingKit} from './training-kit.js'
import {rays} from './hands.js'
import {palmSurface} from './palm-surface.js'
import {skinTint,surfaces} from './dermis.js'

// The source head and body use different poses in the browser. Finish the
// body's actual seam with a raised collar, keeping the neck free to turn.
function collar(data,indices,tailor){
 const {source,edge,xyz}=data
 const ids=new Map(),base=xyz.length/3
 const rings=[.24,.56,.8,.97,1,1.13]
 const index=(k,j)=>j<0?k:base+ids.get(source[k])*rings.length+j
 for(const [a,b] of edge)for(const k of [a,b]){
   if(ids.has(source[k]))continue
   ids.set(source[k],ids.size)
   for(const f of rings)tailor.push(xyz[k*3]*(1-f*.5),147+f*6,xyz[k*3+2],4.25-3.5*f)
 }
 for(const [a,b] of edge)for(let j=0;j<rings.length;j++){
   const i=index(a,j-1),k=index(b,j-1),m=index(a,j),n=index(b,j)
   indices.push(k,i,m,k,m,n)
 }
 return (pos,v)=>{
   for(const [a] of edge){
     const x=pos.getX(a),y=pos.getY(a),z=pos.getZ(a)
     const angle=Math.atan2(x/127,z/79)
     const scale=1+.13*v.neck+.065*v.head
     const top=368+v.legs*60+v.torso*37+v.neckY*8
     for(const [j,f] of rings.entries()){
       const t=Math.min(1,f),s=1-(1-t)**1.5
       const inside=f>1?.68:1
       pos.setXYZ(index(a,j),T.MathUtils.lerp(x,58*scale*Math.sin(angle),s)*inside,
         T.MathUtils.lerp(y,top-9*Math.cos(angle),t)-(f>1?5:0),
         T.MathUtils.lerp(z,12+63*scale*Math.cos(angle),s)*inside)
     }
   }
 }
}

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
 const finish=collar(data,indices,tailor)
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
 const model=new T.Mesh(geo,mat)
 model.name='MetaHuman • LOD0 • 训练服'
 model.castShadow=model.receiveShadow=true
 const neck=actor.head.parent,spine=neck.parent,pelvis=spine.parent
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
   print.update(v.palmSeed)
   shape(v,positions)
   finish(positions,v)
   positions.needsUpdate=true
   geo.computeVertexNormals()
   const n=geo.attributes.normal,normal=new T.Vector3(),other=new T.Vector3()
   for(const [a,b] of pairs){
     normal.fromBufferAttribute(n,a).add(other.fromBufferAttribute(n,b)).normalize()
     for(const i of [a,b])n.setXYZ(i,normal.x,normal.y,normal.z)
   }
   geo.computeBoundingSphere()
   const strength=surfaces[parts.texture][0]*(1+.7*v.handAge)*(1+.53*v.normal)
   mat.normalScale.set(strength,-strength)
   mat.userData.tone.value=2**(.9*v.handTone)
   mat.color.setRGB(...skinTint[parts.pigment]).multiplyScalar(2**(.75*v.tone-.11*v.wear))
   mat.roughness=1+.41*v.rough
   hand.set(0,0,0)
   let total=0
   for(const [i] of data.digits)if(data.xyz[3*i]<0){
     hand.add(other.fromBufferAttribute(positions,i))
     total++
   }
   hand.divideScalar(total)
 }
 function visible(on){
   model.visible=on
   actor.face.userData.turtleneck.value=+on
   for(const part of pelvis.children)if(part!==model&&part!==spine)part.visible=!on
   // The pose driver resets shirt and coat visibility each frame.
   for(const part of spine.children)if(part!==neck){
     part.traverse(child=>child.layers.set(on?2:0))
   }
 }
 const closeup=part=>model.localToWorld(new T.Vector3().fromBufferAttribute(positions,print[part]))
 return {apply,visible,model,closeup,hand:()=>model.localToWorld(hand.clone())}
}
