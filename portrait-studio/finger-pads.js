import {BufferGeometry,BufferAttribute,Vector3} from '/three/three.module.js'

// Refine the exposed fingertips only. The scan keeps its original indices for
// the grip solver, UV welds, six-digit extension and close-up anchors.
export function fingerPads(scan){
 const {padRest,palmRest,position}=scan.attributes,n=position.count
 const edges=new Map(),from=[],to=[],faces=[]
 const cap=Uint8Array.from({length:n},(_,i)=>palmRest.getW(i)!==0&&padRest.getY(i)>-5)
 function split(a,b){
   if(!cap[a]||!cap[b])return -1
   const key=Math.min(a,b)*n+Math.max(a,b)
   if(!edges.has(key)){
     edges.set(key,n+from.length)
     from.push(a);to.push(b)
   }
   return edges.get(key)
 }
 const idx=scan.index.array
 for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2]
   // Requiring both endpoints on the cap gives zero, one or three split
   // edges. The neighbour of a full triangle always shares its midpoint.
   const ab=split(a,b),bc=split(b,c),ca=split(c,a)
   if(ab>=0&&bc>=0)faces.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca)
   else if(ab>=0)faces.push(a,ab,c,ab,b,c)
   else if(bc>=0)faces.push(b,bc,a,bc,c,a)
   else if(ca>=0)faces.push(c,ca,b,ca,a,b)
   else faces.push(a,b,c)
 }
 const geometry=new BufferGeometry()
 geometry.setIndex(faces)
 const count=n+from.length
 function interpolate(name){
   const {array,itemSize:s}=scan.attributes[name],attr=geometry.attributes[name]
   attr.array.set(array)
   for(let i=0;i<from.length;i++){
     for(let j=0;j<s;j++)attr.array[(n+i)*s+j]=(array[from[i]*s+j]+array[to[i]*s+j])*.5
   }
   attr.needsUpdate=true
 }
 for(const [name,attr] of Object.entries(scan.attributes)){
   const size=attr.itemSize
   geometry.setAttribute(name,new BufferAttribute(new Float32Array(count*size),size))
   if(name!=='position'&&name!=='normal'&&name!=='tendon')interpolate(name)
 }
 const normal=new BufferAttribute(new Float32Array(3*count),3)
 geometry.setAttribute('normal',normal)
 const pos=geometry.attributes.position
 const a=new Vector3(),b=new Vector3(),na=new Vector3(),nb=new Vector3(),edge=new Vector3()
 let tendonVersion=-1
 function update(grip=0){
   const src=scan.attributes
   if(src.tendon&&src.tendon.version!==tendonVersion){
     interpolate('tendon')
     tendonVersion=src.tendon.version
   }
   pos.array.set(position.array)
   normal.array.set(src.normal.array)
   // Estimate the arc between the two tangent planes. Keep the exact flat
   // contact surface at full grip and do not round sharp nail-bed creases.
   const curve=(1-grip)*.125
   for(let i=0;i<from.length;i++){
     a.fromBufferAttribute(position,from[i]);b.fromBufferAttribute(position,to[i])
     na.fromBufferAttribute(src.normal,from[i]);nb.fromBufferAttribute(src.normal,to[i])
     edge.subVectors(b,a)
     a.lerp(b,.5)
     if(na.dot(nb)>.55){
       a.addScaledVector(na,curve*Math.min(.72,Math.max(0,-edge.dot(na))))
       a.addScaledVector(nb,curve*Math.min(.72,Math.max(0,edge.dot(nb))))
     }
     a.toArray(pos.array,3*(n+i))
     na.add(nb).normalize().toArray(normal.array,3*(n+i))
   }
   pos.needsUpdate=normal.needsUpdate=true
   geometry.computeBoundingSphere()
 }
 return {geometry,update}
}
