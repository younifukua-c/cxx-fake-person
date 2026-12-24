import * as T from '/three/three.module.js'

const {clamp,lerp,smoothstep}=T.MathUtils
const hemDrop={mariner:91,storm:49,city:127,polar:49,plum:83}

// Project both trouser legs, their pocket flaps, piping and fasteners
// into the neutral coat frame. Leave room for the spine's breathing and
// weight shift. A distant point below the hem cannot widen the waist.
function hipSupport(legs,toCoat,hem){
 const count=32,limits=new Float32Array(count)
 const axes=Array.from(limits,(_,i)=>new T.Vector3(Math.sin(i*2*Math.PI/count),0,Math.cos(i*2*Math.PI/count)))
 const point=new T.Vector3(),legSpace=new T.Matrix4(),m=new T.Matrix4()
 for(const leg of legs){
   leg.updateMatrix()
   legSpace.multiplyMatrices(toCoat,leg.matrix)
   for(const part of leg.children){
     if(!part.isMesh)continue
     part.updateMatrix()
     m.multiplyMatrices(legSpace,part.matrix)
     const a=part.geometry.attributes.position
     for(let i=0;i<a.count;i++){
       point.fromBufferAttribute(a,i).applyMatrix4(m)
       if(point.y<hem-16)continue
       for(let j=0;j<count;j++)limits[j]=Math.max(limits[j],point.dot(axes[j]))
     }
   }
 }
 // Drape the sides over the two legs as one continuous skirt. Intersect
 // radial lines with the supporting planes of their joint convex hull.
 return axes.map(axis=>{
   let r=Infinity
   for(let i=0;i<count;i++){
     const dot=axis.dot(axes[i])
     if(dot>0)r=Math.min(r,(limits[i]+19)/dot)
   }
   return r
 })
}

// Use the freshly tailored mesh, never the previous outfit's extended hem.
// Picking, the moving front panels and the arm fit all need this same surface.
export function fitHem(coat,jacket,legs,spine){
 const drop=hemDrop[jacket]
 if(!drop)return
 const {geometry}=coat
 const {position:p,patternPoint}=geometry.attributes
 for(let i=0;i<p.count;i++){
   const tail=1-smoothstep(patternPoint.getY(i),-50,38)
   if(!tail)continue
   const spread=1+.069*tail
   p.setXYZ(i,p.getX(i)*spread,p.getY(i)-drop*tail,p.getZ(i)*spread)
 }
 const local=new T.Matrix4()
 for(let node=coat;node!==spine;node=node.parent){
   node.updateMatrix()
   local.premultiply(node.matrix)
 }
 const bind=new T.Matrix4().makeScale(spine.scale.x,spine.scale.y,spine.scale.z)
 bind.setPosition(0,spine.position.y,0).multiply(local)
 const support=hipSupport(legs,bind.clone().invert(),p.getY(0))
 for(let i=0;i<p.count;i++){
   const y=p.getY(i)
   if(y>=142)continue
   const x=p.getX(i),z=p.getZ(i),radius=Math.hypot(x,z)
   const meridian=(Math.atan2(x,z)/(2*Math.PI)+1)%1*support.length
   const j=Math.floor(meridian)
   const limit=lerp(support[j],support[(j+1)%support.length],meridian%1)
   // The long first panel spans from the hem to just below the waist.
   // Leave enough ease at both ends for the pocket halfway up this panel.
   const spread=1+(1-smoothstep(y,-5,142))*Math.max(0,limit/radius-1)
   p.setXYZ(i,x*spread,y,z*spread)
 }
 p.needsUpdate=true
 geometry.computeVertexNormals()
 geometry.computeBoundingSphere()
 // Below the waist a long coat hangs from the pelvis. Counter the
 // chest lean and twist gradually, including the final phone reach.
 const rest=p.clone(),delta=new T.Matrix4(),pt=new T.Vector3()
 const weights=Array.from({length:p.count},(_,i)=>.94*(1-smoothstep(rest.getY(i),-62,112)))
 const last=weights.findLastIndex(w=>w>0)
 return ()=>{
   spine.updateMatrix()
   delta.multiplyMatrices(spine.matrix,local).invert().multiply(bind)
   for(let i=0;i<=last;i++){
     const w=weights[i]
     pt.fromBufferAttribute(rest,i).applyMatrix4(delta)
     p.setXYZ(i,lerp(rest.getX(i),pt.x,w),lerp(rest.getY(i),pt.y,w),lerp(rest.getZ(i),pt.z,w))
   }
   p.needsUpdate=true
   geometry.computeVertexNormals()
 }
}

// Project the edges as well as the vertices. A long apron panel can span
// the entire forearm without a single intermediate ring of vertices.
function sideProfile(mesh,spine,sign){
 const matrix=new T.Matrix4()
 // The lining's temporary draw scale during undressing isn't its fitted size.
 for(let o=mesh.parent;o!==spine;o=o.parent){
   o.updateMatrix()
   matrix.premultiply(o.matrix)
 }
 const {attributes:{position},index}=mesh.geometry
 const points=Array.from({length:position.count},(_,i)=>
   new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(matrix))
 const step=5
 const bottom=Math.floor(Math.min(...points.map(p=>p.y))/step)
 const top=Math.ceil(Math.max(...points.map(p=>p.y))/step)
 const width=new Float32Array(top-bottom+1)
 function edge(a,b){
   if(a.y>b.y)[a,b]=[b,a]
   const lo=Math.floor(a.y/step),hi=Math.ceil(b.y/step)
   for(let i=lo;i<=hi;i++){
     const t=clamp((i*step-a.y)/(b.y-a.y||1),0,1)
     width[i-bottom]=Math.max(width[i-bottom],sign*lerp(a.x,b.x,t))
   }
 }
 const n=index?index.count:points.length
 const at=i=>points[index?index.getX(i):i]
 for(let i=0;i<n;i+=3){
   const a=at(i),b=at(i+1),c=at(i+2)
   edge(a,b);edge(b,c);edge(c,a)
 }
 return y=>{
   const row=clamp(y/step,bottom,top)-bottom
   return lerp(width[Math.floor(row)],width[Math.ceil(row)],row%1)
 }
}

// Cache the inward surface in joint space. The dense fingertip mesh only
// needs sampling on outfit/shape changes, never on each frame of a breath.
function inside(mesh,sign){
 const p=mesh.geometry.attributes.position
 const samples=new Map()
 for(let i=0;i<p.count;i++){
   const key=Math.floor(p.getY(i)/8)*256+Math.floor(p.getZ(i)/8)
   const other=samples.get(key)
   if(!other||sign*p.getX(i)<sign*other.x)samples.set(key,new T.Vector3().fromBufferAttribute(p,i))
 }
 return [...samples.values()]
}

export function armClearance(arm,coat,shirt){
 const elbow=arm.children[0],hand=elbow.children[0],sign=Math.sign(arm.position.x)
 const jacket=elbow.children.find(o=>o.userData.part==='coat')
 let sleeve,lining
 const lower=new T.Matrix4(),wrist=new T.Matrix4(),point=new T.Vector3()
 let outer,inner,fingers,padding
 function fit(cut){
   sleeve=inside(jacket.children.find(o=>o.geometry?.attributes.tailoring),sign)
   lining=inside(elbow.children.find(o=>o.userData.ringSize),sign)
   outer=sideProfile(coat,arm.parent,sign)
   inner=sideProfile(shirt,arm.parent,sign)
   fingers=inside(hand.children.find(o=>o.visible&&o.geometry?.attributes.tendon),sign)
   // The quilt shader adds relief to both the sleeve and the torso.
   padding=cut==='alpine'?9.4:cut==='forest'||cut==='polar'?2.2:0
 }
 function pose(release){
   const blend=smoothstep(release,0,.42)
   const forearm=blend===1?lining:sleeve
   const loft=padding*(1-blend)
   const width=y=>lerp(outer(y),inner(y),blend)
   arm.updateMatrix()
   elbow.updateMatrix()
   lower.multiplyMatrices(arm.matrix,elbow.matrix)
   // First clear the upper part of the sleeve by turning at the shoulder.
   // Leave the joint origins, lengths, forearm flexion and wrist axes intact.
   let lift=0
   for(const local of forearm){
     if(local.y < -60)continue
     point.copy(local).applyMatrix4(lower)
     const depth=arm.position.y-point.y
     lift=Math.max(lift,(width(point.y)+2*loft+4-sign*point.x)/depth)
   }
   lift=clamp(lift*1.06,0,.46)
   arm.rotation.z+=sign*lift
   arm.updateMatrix()
   lower.multiplyMatrices(arm.matrix,elbow.matrix)
   hand.updateMatrix()
   wrist.multiplyMatrices(lower,hand.matrix)
   // Let the forearm settle back towards vertical until the cuff or a finger
   // would touch. An already lifted arm should keep its authored gesture.
   let bend=-lift
   const pivotY=lower.elements[13]
   function constrain(samples,matrix,margin){
     for(const local of samples){
       point.copy(local).applyMatrix4(matrix)
       const depth=pivotY-point.y
       if(depth<45)continue
       bend=Math.max(bend,(width(point.y)+margin-sign*point.x)/depth)
     }
   }
   constrain(forearm,lower,3+2*loft)
   constrain(fingers,wrist,5+loft)
   elbow.rotation.z+=sign*clamp(bend,-lift,.33)
 }
 return {fit,pose}
}
