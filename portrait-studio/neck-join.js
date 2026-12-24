import * as T from '/three/three.module.js'
import {sculptSurface} from './training-kit.js'
import {throatRelief} from '/src/render/inspection-neck.js'
import {bindWhiskerRoots} from './whiskers.js'
const {smoothstep:ramp}=T.MathUtils

// The two LOD0 meshes share a complete seam. Find it before the face UV
// islands split the vertices, then match the loops in their neutral pose.
function seam({points,index},{xyz,edge}){
 const size=points.length/3,edges=new Set()
 for(let i=0;i<index.length;i++){
   const a=index[i],b=index[i%3===2?i-2:i+1]
   if(!edges.delete(b*size+a))edges.add(a*size+b)
 }
 const face=[...edges].map(n=>Math.floor(n/size)).filter(i=>points[3*i+1]<-40)
 const body=edge.map(([i])=>i)
 const byAngle=(p,d)=>(a,b)=>Math.atan2(p[a*3],p[a*3+2]+d)-Math.atan2(p[b*3],p[b*3+2]+d)
 face.sort(byAngle(points,40))
 body.sort(byAngle(xyz,0))
 if(body.length!==face.length)throw Error('头颈边界数量不匹配')
 return face.map((a,i)=>{
   const b=body[i]
   if(Math.hypot(points[3*a]*.097-xyz[3*b],points[3*a+2]*.097+3.9-xyz[3*b+2])>1)
     throw Error('头颈边界顺序不匹配')
   return [a,b]
 })
}

// Anchor the shared boundary in the moving upper body. Apply the same correction
// to the depth pass, even while the head turns and the torso breathes.
export function neckJoin(actor,data,model,tint){
 const {face,fitSource}=actor
 const {points,index,indices}=fitSource
 const pairs=seam(fitSource,data)
 const boundary=new Map(pairs)
 const raw=new T.BufferGeometry()
 const pos=new T.BufferAttribute(points.slice(),3)
 raw.setAttribute('position',pos)
 raw.setIndex(new T.BufferAttribute(index,1))
 const fitted=new T.BufferAttribute(new Float32Array(indices.length*4),4)
 const normals=new T.BufferAttribute(new Float32Array(indices.length*3),3)
 face.geometry.setAttribute('fitPosition',fitted)
 face.geometry.setAttribute('fitNormal',normals)
 const inv=new T.Matrix4(),normalMatrix=new T.Matrix3()
 const active={value:0}
 const collar={value:new T.Matrix4()}
 const roots=bindWhiskerRoots(face,collar,{value:inv},active)
 const before=face.onBeforeRender
 face.onBeforeRender=face.onBeforeShadow=function(...args){
   before.apply(this,args)
   inv.copy(face.matrixWorld).invert().multiply(model.matrixWorld)
   normalMatrix.getNormalMatrix(inv)
 }
 for(const mat of [face.material,face.customDepthMaterial]){
   const compile=mat.onBeforeCompile
   const key=mat.customProgramCacheKey()
   mat.customProgramCacheKey=()=>key+'-studio-neck'
   mat.onBeforeCompile=function(shader,...args){
     compile.call(this,shader,...args)
     Object.assign(shader.uniforms,{bodyFit:active,fromBody:{value:inv},fromBodyNormal:{value:normalMatrix}})
     shader.vertexShader=`attribute vec4 fitPosition; attribute vec3 fitNormal;
       uniform float bodyFit; uniform mat4 fromBody; uniform mat3 fromBodyNormal;
       varying float fitWeight; varying vec3 sculptPoint;
     `+shader.vertexShader.replace('#include <project_vertex>',`
       fitWeight=bodyFit*fitPosition.w*smoothstep(18.,82.,-position.y);
       sculptPoint=fitPosition.xyz;
       transformed=mix(transformed,(fromBody*vec4(fitPosition.xyz,1.)).xyz,bodyFit*fitPosition.w);
       #include <project_vertex>
     `).replace('#include <normal_vertex>',`
       transformedNormal=mix(transformedNormal,normalMatrix*fromBodyNormal*fitNormal,bodyFit*fitPosition.w);
       #include <normal_vertex>
     `)
     if(mat===face.material){
       collar.value=shader.uniforms.collarBind.value
       shader.uniforms.sculptTone={value:tint}
       shader.fragmentShader=sculptSurface+'\nvarying float fitWeight; uniform vec3 sculptTone;\n'+shader.fragmentShader
       .replace('#include <lights_physical_fragment>',`
         float sculptMix=smoothstep(.03,.97,fitWeight);
         diffuseColor.rgb=mix(diffuseColor.rgb,clayTint()*sculptTone,sculptMix);
         normal=normalize(mix(normal,normalize(vNormal),sculptMix));
         roughnessFactor=mix(roughnessFactor,.8,sculptMix);
         #include <lights_physical_fragment>
       `)
       .replace('#include <opaque_fragment>',`
         outgoingLight=mix(outgoingLight,reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,sculptMix);
         #include <opaque_fragment>
       `)
     }
   }
   mat.needsUpdate=true
 }
 // Propagate each shoulder edit from the closest boundary vertices into
 // the original clavicle surface. Keep the throat and jaw free to move.
 const near=[],influence=new Float32Array(points.length/3)
 for(let i=0;i<points.length/3;i++){
   const x=points[i*3],y=points[i*3+1],z=points[i*3+2]
   if(y>=38)continue
   // Recover the original nape before the collar deformation starts. The
   // front needs a later hand-off so the jaw, chin and beard move together.
   const nape=ramp(-z,39,84)*(1-ramp(Math.abs(x),43,69))
   const front=ramp(z,6,45)
   influence[i]=boundary.has(i)?1:Math.max(nape*ramp(-y,-24,45),ramp(-y,19+20*front,87+15*front))
   if(y>8&&!influence[i])continue
   const weights=pairs.map(([a,b])=>{
     const distance=Math.hypot(x-points[3*a],y-points[3*a+1],z-points[3*a+2])
     return [a,b,distance]
   }).sort((a,b)=>a[2]-b[2]).slice(0,8)
   const falloff=1-ramp(weights[0][2],0,104)
   near.push({i,x,y,z,weights,falloff})
 }
 const vertex=new T.Vector3(),offset=new T.Vector3(),n=new T.Vector3()
 const map=(x,y,z)=>vertex.set(.647*x,.647*y+414,.647*z+30)
 function apply(body,v){
   const p=body.attributes.position
   const shift=v.legs*60+v.torso*37
   const deltas=new Map()
   for(const [a,b] of pairs){
     const base=map(points[3*a],points[3*a+1],points[3*a+2])
     base.y+=shift
     deltas.set(a,new T.Vector3().fromBufferAttribute(p,b).sub(base))
   }
   for(const {i,x,y,z,weights,falloff} of near){
     const b=boundary.get(i)
     if(b!==undefined){pos.setXYZ(i,p.getX(b),p.getY(b),p.getZ(b));continue}
     let total=0
     offset.setScalar(0)
     for(const [a,,d] of weights){
       const amount=1/(d*d+.01)
       total+=amount
       offset.addScaledVector(deltas.get(a),amount)
     }
     const throat=1-falloff
     const q=map(x,y,z)
     const volume=ramp(-y,12,61)
     const front=ramp(z,-24,18)
     const jaw=Math.exp(-(((y+65)/43)**2))
     q.x*=1+(.14*v.neck+.066*v.neckFlare*jaw)*throat*volume
     q.y+=shift+throat*(v.neckY*12-5*front*jaw)
     q.z+=throat*volume*(.064*v.neck*z+front*(7+6*v.neck+9*jaw*v.jawThroat+
       .65*throatRelief(x,y,Math.max(z,35),v.larynx,v.larynxY,v.larynxWidth,v.female)))
     q.addScaledVector(offset,falloff/total)
     pos.setXYZ(i,q.x,q.y,q.z)
   }
   raw.computeVertexNormals()
   const normal=raw.attributes.normal
   for(const [i,b] of pairs){
     n.fromBufferAttribute(normal,i).add(offset.fromBufferAttribute(body.attributes.normal,b)).normalize()
     normal.setXYZ(i,n.x,n.y,n.z)
     body.attributes.normal.setXYZ(b,n.x,n.y,n.z)
   }
   for(let j=0;j<indices.length;j++){
     const i=indices[j]
     if(!influence[i])continue
     fitted.setXYZW(j,pos.getX(i),pos.getY(i),pos.getZ(i),influence[i])
     normals.setXYZ(j,normal.getX(i),normal.getY(i),normal.getZ(i))
   }
   fitted.needsUpdate=normals.needsUpdate=true
 }
 return {apply,roots,visible:on=>{active.value=+on}}
}
