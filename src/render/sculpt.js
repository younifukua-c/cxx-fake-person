import * as T from '/three/three.module.js'

const cache=new Map()
export const joint=(parent,x=0,y=0,z=0)=>{
  const node=new T.Group()
  node.position.set(x,y,z)
  parent.add(node)
  return node
}
export function paint(hex,finish=0){
  const key=hex+'-'+finish
  if(!cache.has(key))cache.set(key,new T.MeshPhongMaterial({
    color:hex,shininess:[16,32,54][finish],specular:[0x151316,0x44342b,0xb49063][finish],
    side:T.DoubleSide
  }))
  return cache.get(key)
}
export function mesh(root,geometry,coat,x=0,y=0,z=0){
  const obj=new T.Mesh(geometry,typeof coat==='number'?paint(coat):coat)
  obj.position.set(x,y,z)
  obj.castShadow=true;obj.receiveShadow=true
  root.add(obj)
  return obj
}
const sphere=new T.SphereGeometry(1,18,12)
export function oval(root,c,x,y,z,w,h,d){
  const o=mesh(root,sphere,c,x,y,z)
  o.scale.set(w,h,d)
  return o
}
export function panel(root,c,x,y,z,w,h,d,r=3){
  const a=w/2-r,b=h/2-r
  const s=new T.Shape()
  s.moveTo(-a,-b);s.lineTo(a,-b);s.lineTo(a,b);s.lineTo(-a,b);s.closePath()
  return mesh(root,new T.ExtrudeGeometry(s,{depth:d,bevelSegments:2,bevelSize:r,bevelThickness:r}),c,x,y,z-d/2)
}
export function seam(root,c,thickness,points){
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  return mesh(root,new T.TubeGeometry(curve,points.length*3,thickness,6),c)
}
export function topology(points,index){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// Sections are measured up the local bone. Eccentricity and oblique hems
// describe a cuff or a fold without stretching a photograph over the joint.
export function form(root,c,rows,wrinkle=0,n=32){
  const points=[],index=[]
  for(const [j,[y,w,d=w,z=0,x=0,tilt=0,slant=0]] of rows.entries()){
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,s=Math.sin(a),b=Math.cos(a)
      const f=1+wrinkle*(.53*Math.sin(5*a+y*.016)+.25*Math.cos(9*a-y*.035)+.22*Math.sin(3*a+j))
      points.push(x+w*s*f,y+tilt*b+slant*s,z+d*b*f)
      const k=j*n+i,l=j*n+(i+1)%n
      if(j)index.push(k-n,l-n,k,l-n,l,k)
      if(i>0&&i<n-1){
        if(!j)index.push(0,l,k)
        if(j===rows.length-1)index.push(j*n,k,l)
      }
    }
  }
  return mesh(root,topology(points,index),c)
}

// Batch decorations attached to the same rigid joint, keeping the moving
// fingers, elbows and knees independent and the model hierarchy intact.
export function batchParts(node){
  const bins=new Map()
  for(const child of node.children){
    if(child.isGroup){batchParts(child);continue}
    if(!child.isMesh||child.material.vertexColors||child.material.map)continue
    const set=bins.get(child.material)||[]
    set.push(child)
    bins.set(child.material,set)
  }
  for(const [mat,list] of bins){
    if(list.length<2)continue
    const points=[],index=[],normals=[]
    const v=new T.Vector3(),m=new T.Matrix3()
    for(const o of list){
      const g=o.geometry,{position,normal}=g.attributes,offset=points.length/3
      o.updateMatrix();m.getNormalMatrix(o.matrix)
      for(let i=0;i<position.count;i++){
        v.fromBufferAttribute(position,i).applyMatrix4(o.matrix)
        points.push(v.x,v.y,v.z)
        v.fromBufferAttribute(normal,i).applyMatrix3(m).normalize()
        normals.push(v.x,v.y,v.z)
      }
      for(let i=0;i<(g.index?.count??position.count);i++)index.push(offset+(g.index?g.index.getX(i):i))
      node.remove(o)
    }
    const g=topology(points,index)
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    mesh(node,g,mat)
  }
}
