import * as T from '/three/three.module.js'
import {mergeGeometries} from '/three/utils/BufferGeometryUtils.js'

// Each assembly has its own outward +Z axis. Millimetre-scale dimensions
// refer to the finished piece, including its rolled or polished edge.
export function assembly(parent,name,x=0,y=0,z=0){
  const part=new T.Group()
  part.position.set(x,y,z)
  part.name=name
  parent.add(part)
  return part
}

export function attach(parent,geometry,finish,x,y,z){
  const part=new T.Mesh(geometry,finish)
  part.position.set(x,y,z)
  parent.add(part)
  return part
}

export function plate(parent,finish,w,h,d,x,y,z,r=1.2,edge=.32){
  const b=Math.min(edge,d*.44,w*.24,h*.24)
  const u=w/2-b,v=h/2-b
  r=Math.min(r,u,v)
  const outline=new T.Shape()
  outline.moveTo(-u+r,-v)
  outline.lineTo(u-r,-v);outline.absarc(u-r,-v+r,r,-Math.PI/2,0)
  outline.lineTo(u,v-r);outline.absarc(u-r,v-r,r,0,Math.PI/2)
  outline.lineTo(-u+r,v);outline.absarc(-u+r,v-r,r,Math.PI/2,Math.PI)
  outline.lineTo(-u,-v+r);outline.absarc(-u+r,-v+r,r,Math.PI,1.5*Math.PI)
  const path=new T.ExtrudeGeometry(outline,{depth:d-2*b,bevelSize:b,bevelThickness:b,
    bevelSegments:b>.55?5:2,curveSegments:r>2?6:3})
  path.translate(0,0,b-d/2)
  // The duplicated vertices of the extrusion otherwise make every rolled
  // corner look faceted in the strip light.
  const {position,normal}=path.attributes
  for(let i=0;i<position.count;i++){
    const px=position.getX(i),py=position.getY(i),pz=position.getZ(i)
    const nx=px-T.MathUtils.clamp(px,r-u,u-r),ny=py-T.MathUtils.clamp(py,r-v,v-r)
    const nz=pz-T.MathUtils.clamp(pz,b-d/2,d/2-b)
    const rad=Math.hypot(nx,ny),k=Math.max(0,rad-r)/Math.max(.0001,rad)
    const len=Math.hypot(nx*k,ny*k,nz)
    if(len>.0001)normal.setXYZ(i,nx*k/len,ny*k/len,nz/len)
  }
  return attach(parent,path,finish,x,y,z)
}

// A turned profile leaves an actual through-bore for the optical train.
export function turned(parent,finish,profile,x=0,y=0,z=0,steps=96){
  const path=profile.map(([r,h])=>new T.Vector2(r,h))
  const geometry=new T.LatheGeometry(path,steps)
  geometry.rotateX(Math.PI/2)
  return attach(parent,geometry,finish,x,y,z)
}

export function ring(parent,finish,r,bore,height,x,y,z,edge=.22){
  const b=Math.min(edge,(r-bore)*.4,height*.44)
  return turned(parent,finish,[
    [bore,0],[r-b,0],[r,b],[r,height-b],[r-b,height],[bore+b,height],[bore,height-b],[bore,0]
  ],x,y,z,r>15?112:r>4?52:24)
}

export function cap(parent,finish,r,h,x,y,z,b=.26){
  return ring(parent,finish,r,0,h,x,y,z,b)
}

// Cut a continuous fluted surface instead of intersecting a row of boxes.
// The flats and both flanks of every tooth retain separate highlights.
export function flutes(parent,finish,r,z,h,count,cut=.54){
  const xyz=[],uv=[]
  const path=[0,.24,.72,1]
  function point(i,j,end){
    const a=2*Math.PI*(i+path[j])/count
    const rad=r-(j===0||j===3?cut:0)
    xyz.push(rad*Math.cos(a),rad*Math.sin(a),z+end*h)
    uv.push((i+path[j])/count,end)
  }
  for(let i=0;i<count;i++)for(let j=0;j<3;j++){
    point(i,j,0);point(i,j+1,0);point(i,j+1,1)
    point(i,j,0);point(i,j+1,1);point(i,j,1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return attach(parent,g,finish,0,0,0)
}

export function screw(parent,m,x,y,z,r=1.16){
  cap(parent,m.rubber,r+.18,.38,x,y,z)
  cap(parent,m.steel,r,.32,x,y,z+.3)
  attach(parent,new T.BoxGeometry(1.6*r,.27*r,.12),m.black,x,y,z+.62).rotation.z=x*.77+y
}

// Batch only rigid pieces. The iris, button travel and glass retain their
// own coordinates. No matrix updates or material allocation on idle frames.
export function consolidate(root){
  const batches=new Map()
  for(const part of root.children){
    if(!part.isMesh||part.material.transparent)continue
    if(!batches.has(part.material))batches.set(part.material,[])
    batches.get(part.material).push(part)
  }
  for(const [material,parts] of batches){
    if(parts.length===1)continue
    const geometry=mergeGeometries(parts.map(part=>{
      part.updateMatrix()
      const g=part.geometry
      if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
      return g.applyMatrix4(part.matrix)
    }))
    for(const part of parts){
      root.remove(part)
      part.geometry.dispose()
    }
    attach(root,geometry,material,0,0,0)
  }
}
