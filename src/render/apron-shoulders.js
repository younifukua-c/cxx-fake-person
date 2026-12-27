import {MathUtils,Matrix4,Vector3} from '/three/three.module.js'

// The sleeve cap moves in arm space. The bib, straps and their stitches
// are cut on the torso. Sample the upper surface in that same frame, then
// ease both edges of the ribbon over it before computing their normals.
export function apronShoulders(coat,limbs,{binding,floss}){
  const inverse=new Matrix4(),relative=new Matrix4()
  // Reuse narrow strips in torso space. A stitch only tests its own
  // strip, even when both arms lift at the same time.
  const strips=new Map(),strip=x=>Math.floor(x/12)
  const caps=limbs.map(({sleeve:{top}})=>{
    const p=top.geometry.attributes.position
    const index=top.geometry.index.array
    const cap=[],faces=[]
    for(let i=0;i<p.count;i++)cap[i]=p.getY(i)>-55?new Vector3():null
    for(let i=0;i<index.length;i+=3){
      const a=cap[index[i]],b=cap[index[i+1]],c=cap[index[i+2]]
      if(a&&b&&c)faces.push({a,b,c,minX:0,maxX:0,minZ:0,maxZ:0,inv:0})
    }
    return {top,p,cap,faces}
  })
  function sample(){
    for(const bin of strips.values())bin.length=0
    coat.updateWorldMatrix(true,false)
    inverse.copy(coat.matrixWorld).invert()
    for(const {top,p,cap,faces} of caps){
      top.updateWorldMatrix(true,false)
      relative.multiplyMatrices(inverse,top.matrixWorld)
      for(let i=0;i<cap.length;i++)cap[i]?.fromBufferAttribute(p,i).applyMatrix4(relative)
      for(const f of faces){
        const {a,b,c}=f
        f.minX=Math.min(a.x,b.x,c.x)
        f.maxX=Math.max(a.x,b.x,c.x)
        f.minZ=Math.min(a.z,b.z,c.z)
        f.maxZ=Math.max(a.z,b.z,c.z)
        const det=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
        if(!Number.isFinite(det)||Math.abs(det)<1e-6)continue
        f.inv=1/det
        const end=strip(f.maxX)
        for(let i=strip(f.minX);i<=end;i++){
          if(!strips.has(i))strips.set(i,[])
          strips.get(i).push(f)
        }
      }
    }
  }
  // Interpolate on the sleeve triangles. A distance to the nearest
  // vertex misses the middle of the cap when the upper arm turns.
  function support(x,y,z,ease){
    let h=y
    const bin=strips.get(strip(x))
    if(!bin)return h
    for(const f of bin){
      if(x<f.minX||x>f.maxX||z<f.minZ||z>f.maxZ)continue
      const {a,b,c}=f,dx=x-a.x,dz=z-a.z
      const u=(dx*(c.z-a.z)-dz*(c.x-a.x))*f.inv
      const v=(dz*(b.x-a.x)-dx*(b.z-a.z))*f.inv
      if(u>=0&&v>=0&&u+v<=1)h=Math.max(h,a.y+u*(b.y-a.y)+v*(c.y-a.y)+ease)
    }
    return h
  }
  function fit(material,p){
    if(material!==binding&&material!==floss)return
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)
      if(y<275)continue
      const x=p.getX(i),z=p.getZ(i)
      const height=support(x,y,z,material===floss?2.3:1.8)
      if(height>y)p.setY(i,MathUtils.lerp(y,height,MathUtils.smoothstep(y,275,307)))
    }
  }
  return {sample,fit}
}
