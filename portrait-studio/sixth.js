import * as T from '/three/three.module.js'

// The scan has UV seams. Follow the cut in position space so each end of
// the graft has exactly one closed loop, including across texture islands.
function rim(indices,weld,start){
 const next=new Map()
 for(let j=0;j<indices.length;j+=3){
   for(let k=0;k<3;k++){
     const a=weld[indices[j+k]],b=weld[indices[j+(k+1)%3]]
     if(!next.delete(b+','+a))next.set(a+','+b,[a,b])
   }
 }
 const edges=new Map(next.values()),loop=[]
 let i=start
 while(edges.has(i)){
   loop.push(i)
   const n=edges.get(i)
   edges.delete(i)
   i=n
 }
 if(i!==start||edges.size||!loop.length)throw Error('第六指接缝未闭合')
 return loop
}

const cache=new WeakMap()
export function sixDigitMesh(source){
 if(cache.has(source))return cache.get(source)
 const {xyz,uv,weights}=source
 const base=xyz.length/3,lookup=new Map()
 const weld=Array.from({length:base},(_,i)=>{
   const key=xyz.slice(3*i,3*i+3).join(',')
   if(!lookup.has(key))lookup.set(key,i)
   return lookup.get(key)
 })
 const socket=[],tip=[],kept=[]
 for(let j=0;j<source.index.length;j+=3){
   const tri=source.index.slice(j,j+3)
   // Cut a socket on the ulnar side. Select the distal phalanges by
   // skeletal influence, never by a box that also contains the ring finger.
   const side=tri.every(i=>xyz[3*i+1]<-34&&xyz[3*i+1]>-55&&xyz[3*i+2]<-23)
   if(side)socket.push(...tri)
   else kept.push(...tri)
   if(tri.every(i=>xyz[3*i+1]<-66&&weights[5*i+4]>.6))tip.push(...tri)
 }
 // LOD0 landmarks on the dorsal side of the palm and the little finger.
 const palm=rim(socket,weld,4028),end=rim(tip,weld,509)
 const vertices=[...new Set(tip)],id=new Map(vertices.map((i,k)=>[i,base+k]))
 const coords=uv.slice()
 for(const i of vertices)coords.push(uv[i*2],uv[i*2+1])
 const faces=tip.map(i=>id.get(i))
 const rings=[],rows=5,count=end.length
 // Separate UVs for the web, welded to the two original surfaces.
 for(let r=0;r<=rows;r++){
   const n=r?count:palm.length
   const ring=[]
   for(let k=0;k<n;k++){
     ring.push(coords.length/2)
     const angle=k*2*Math.PI/n
     coords.push(.629+.014*r/rows+.003*Math.sin(angle),.958+.006*Math.cos(angle))
   }
   rings.push(ring)
   if(!r)continue
   const a=rings[r-1],b=ring
   let j=0,k=0
   while(j<a.length||k<b.length){
     const u=a[j%a.length],v=b[k%b.length]
     if((j+1)/a.length<=(k+1)/b.length)faces.push(u,a[++j%a.length],v)
     else faces.push(u,b[++k%b.length],v)
   }
 }

 const index=kept.concat(faces)
 // Smooth through both joins with the same neighbours in rest and grip.
 // Include the adjacent palm on both sides of the UV seam.
 const shared=[...weld,...vertices.map(i=>id.get(weld[i]))]
 for(const ring of rings)for(const i of ring)shared[i]=i
 palm.forEach((i,k)=>shared[rings[0][k]]=i)
 end.forEach((i,k)=>shared[rings[rows][k]]=id.get(i))
 const links=new Map()
 for(let j=0;j<index.length;j+=3)for(let k=0;k<3;k++){
   const i=shared[index[j+k]]
   if(!links.has(i))links.set(i,new Set())
   links.get(i).add(shared[index[j+(k+1)%3]])
 }
 const patches=new Map()
 let layer=new Set(rings.flat().map(i=>shared[i]))
 for(const weight of [.61,.52,.36,.17,.06]){
   const next=new Set()
   for(const i of layer){
     if(patches.has(i))continue
     patches.set(i,{weight,mean:new T.Vector3(),neighbors:[...links.get(i)]})
     for(const n of links.get(i))next.add(n)
   }
   layer=next
 }
 // Build the web in the same space as the current pose. The base grows
 // outward from the palm and rolls towards the bottom of the phone.
 function fit(points,sign,gripping,flex){
   for(let j=0;j<vertices.length;j++){
     const i=vertices[j],p=points[i],q=points[base+j]
     if(gripping)q.set(.94*p.x+1.56*sign,.94*p.y-15.5,.91*p.z-.45)
     else q.set(.91*p.x,.93*p.y-.4,.88*p.z-16.8)
     if(flex)flex[base+j]=.85*flex[i]
   }
   for(let k=0;k<palm.length;k++){
     points[rings[0][k]]=points[palm[k]]
     if(flex)flex[rings[0][k]]=flex[palm[k]]
   }
   for(let k=0;k<count;k++){
     const dst=id.get(end[k]),b=points[dst],u=k*palm.length/count
     const j=Math.floor(u),s=palm[j],e=palm[(j+1)%palm.length]
     const a=points[s].clone().lerp(points[e],u-j)
     points[rings[rows][k]]=b
     if(flex)flex[rings[rows][k]]=flex[dst]
     const outer=(1-Math.sin(2*Math.PI*k/count))*.5
     const span=1.1+outer*(gripping?7.6:11)
     const c=a.clone(),d=b.clone()
     if(gripping){
       c.y-=span*.84
       d.x-=span*.68*sign;d.z-=span*.38
     }else{
       c.z-=span
       d.y+=span*.91
     }
     for(let r=1;r<rows;r++){
       const i=rings[r][k],t=r/rows,f=1-t
       points[i].copy(a).multiplyScalar(f*f*f).addScaledVector(c,3*f*f*t)
         .addScaledVector(d,3*f*t*t).addScaledVector(b,t*t*t)
       if(flex)flex[i]=T.MathUtils.lerp(T.MathUtils.lerp(flex[s],flex[e],u-j),flex[dst],t)
     }
   }
   for(let pass=0;pass<8;pass++){
     for(const {mean,neighbors} of patches.values()){
       mean.set(0,0,0)
       for(const i of neighbors)mean.add(points[i])
       mean.divideScalar(neighbors.length)
     }
     for(const [i,{mean,weight}] of patches)points[i].lerp(mean,weight)
   }
   for(let i=0;i<shared.length;i++)points[i]=points[shared[i]]
 }
 const result={...source,uv:coords,index,base,source,vertices,kept,fit}
 result.extend=(pos,sign,flex)=>{
   const points=Array.from({length:coords.length/2},(_,i)=>i<base?new T.Vector3().fromBufferAttribute(pos,i):new T.Vector3())
   fit(points,sign,false,flex)
   for(let i=0;i<points.length;i++)points[i].toArray(pos.array,3*i)
 }
 const rest=new T.Float32BufferAttribute(new Float32Array(coords.length/2*3),3)
 rest.array.set(xyz)
 result.extend(rest,1)
 result.xyz=rest.array
 cache.set(source,result)
 return result
}
