import * as T from '/three/three.module.js'

export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export function noise(seed){
  let n=seed
  return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
}
export function group(parent,x=0,y=0,z=0){
  const g=new T.Group()
  parent.add(g);g.position.set(x,y,z)
  return g
}
export function paint(size,draw){
  const c=document.createElement('canvas')
  c.width=c.height=size
  draw(c.getContext('2d'),size)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
// Geometry, scans and shared materials live only for the duration of the visit.
export function craft(){
  const materials=new Map(),geos=new Set(),textures=new Set()
  const loader=new T.TextureLoader()
  function scan(name,kind){
    const t=loader.load('/art/garden/'+name+'-'+kind+'.webp')
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
    if(kind==='base')t.colorSpace=T.SRGBColorSpace
    textures.add(t)
    return t
  }
  function material(id,color=0xffffff,options={}){
    if(materials.has(id))return materials.get(id)
    const m=new T.MeshStandardMaterial({color,roughness:.75,...options})
    materials.set(id,m)
    return m
  }
  for(const [name,id,tint] of [['farm_soil','soil',0xceb297],['weathered_planks','wood',0xb58a60],['brown_leather','hide',0xe8b57a]]){
    const map=scan(name,'base'),normalMap=scan(name,'normal')
    if(id==='wood'){map.repeat.set(1,.14);normalMap.repeat.copy(map.repeat)}
    material(id,tint,{map,normalMap,roughness:id==='hide'?.58:.91})
  }
  const boxGeo=new T.BoxGeometry(),ballGeo=new T.SphereGeometry(1,20,13)
  const cylinders=new Map(),rings=new Map()
  function mesh(parent,geo,m,x=0,y=0,z=0){
    const obj=new T.Mesh(geo,typeof m==='object'?m:material(m,m))
    geos.add(geo)
    obj.position.set(x,y,z)
    obj.castShadow=obj.receiveShadow=true
    parent.add(obj)
    return obj
  }
  const box=(p,m,x,y,z,a,b,c)=>{const o=mesh(p,boxGeo,m,x,y,z);o.scale.set(a,b,c);return o}
  const ball=(p,m,x,y,z,a,b=a,c=a)=>{const o=mesh(p,ballGeo,m,x,y,z);o.scale.set(a,b,c);return o}
  function rod(p,m,a,b,r,r2=r){
    const dir=b.clone().sub(a),q=r2/r
    if(!cylinders.has(q))cylinders.set(q,new T.CylinderGeometry(q,1,1,16))
    const o=mesh(p,cylinders.get(q),m)
    o.scale.set(r,dir.length(),r)
    o.position.lerpVectors(a,b,.5)
    o.quaternion.setFromUnitVectors(v(0,1),dir.normalize())
    return o
  }
  function ring(p,m,x,y,z,r,tube){
    const q=tube/r
    if(!rings.has(q))rings.set(q,new T.TorusGeometry(1,q,7,40))
    const o=mesh(p,rings.get(q),m,x,y,z)
    o.scale.setScalar(r);o.rotation.x=Math.PI/2
    return o
  }
  function line(p,m,pts,r,n=14){
    return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts),n,r,7,false),m)
  }
  const shadowTexture=paint(128,(c,n)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#120900ed');g.addColorStop(.55,'#12090088');g.addColorStop(1,'#12090000')
    c.fillStyle=g;c.fillRect(0,0,n,n)
  })
  const shadeMat=new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false})
  const square=new T.PlaneGeometry()
  function shade(p,x,y,z,r){
    const o=mesh(p,square,shadeMat,x,y,z)
    o.rotation.x=-Math.PI/2;o.scale.setScalar(r);o.castShadow=false
    return o
  }
  function dispose(){
    for(const geo of geos)geo.dispose()
    for(const mat of [...materials.values(),shadeMat]){
      for(const t of [mat.map,mat.bumpMap,mat.alphaMap])if(t)textures.add(t)
      mat.dispose()
    }
    for(const t of textures)t.dispose()
  }
  return {mesh,box,ball,rod,ring,line,shade,material,dispose,geos}
}
