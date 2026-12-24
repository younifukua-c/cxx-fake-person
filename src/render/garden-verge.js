import * as T from '/three/three.module.js'
import {paint,v,noise} from './garden-craft.js'

// Low planting around the outside of the bed. None of it belongs to the
// picking hierarchy. The working soil stays clear of decorative plants.
export function verge(scene,a){
  const random=noise(6173),tau=Math.PI*2
  const geometry=new T.PlaneGeometry(1,1,2,7)
  const {position,uv}=geometry.attributes
  const colors=[]
  for(let i=0;i<position.count;i++){
    const t=uv.getY(i),u=uv.getX(i)-.5
    position.setXYZ(i,u*(.1+Math.sin(t*3.1)**.53)*(1-.59*t),t-.33*t*t,.67*t*t+.088*Math.abs(u))
    const value=.14+t*.82
    colors.push(value,value,value)
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const grass=a.material('grass',0xffffff,{vertexColors:true,side:T.DoubleSide,roughness:.7})
  const soil=a.material('soil')
  const stone=a.material('rock',0xafac9e,{map:soil.map,normalMap:soil.normalMap})
  const petal=a.material('petal',0xffce73,{roughness:.52})
  const grassItems=[],pebbles=[],petals=[]
  const green=[0x71864d,0x47572f,0x394e48,0x5f7839,0x606d32,0x33644b,0x658848]
  for(let i=0;i<1150;i++){
    const edge=i<680
    const s=random()<.5?-1:1
    const x=edge?s*(1.715+random()*1.35):(random()-.5)*6
    const z=edge?(random()-.5)*4:s*(1.19+random()*.99)
    if(x>1.69&&z>.03&&z<1.35)continue
    const h=.081+random()**2*(z>0?.21:.46)
    const spread=random()
    if(spread<.42||x>1.65&&z>0){
      const r=.015+random()**3*.105
      pebbles.push([x,-.21,z,r,.5*r,1.2*r,random()*tau,0,0xb2ada7])
      continue
    }
    for(let k=0;k<6;k++){
      const theta=random()*tau
      const height=h*(.61+.39*random())
      grassItems.push([x,-.22,z,height*(.14+random()*.17),height,height,theta,random()-.3,green[Math.floor(random()*7)]])
    }
    if(spread>.98){
      for(let j=0;j<5;j++){
        const r=.012+random()*.021
        petals.push([x+(random()-.5)*.19,-.21+h*.53,z+(random()-.5)*.21,r,.54*r,r,random()*tau,0,j%2?0xf3ce75:0xc57322])
      }
    }
  }
  for(let i=0;i<1440;i++){
    const side=random()<.5?1:-1,vertical=random()<.5
    const pos=(random()-.5)*(vertical?2.13:3.16)
    if(Math.sin(9*pos+side)+random()<.4)continue
    const x=vertical?side*(1.606+random()*.056):pos
    const z=vertical?pos:side*(1.08+random()*.052)
    const r=.005+random()*.019
    grassItems.push([x,.101,z,.6*r,r*1.9,r*1.5,random()*tau,random(),green[i%7]])
  }
  function scatter(geo,m,items){
    a.geos.add(geo)
    const mesh=new T.InstancedMesh(geo,m,items.length)
    const tmp=new T.Object3D()
    items.forEach(([x,y,z,w,h,l,angle,tilt,c],i)=>{
      tmp.position.set(x,y,z);tmp.scale.set(w,h,l);tmp.rotation.set(tilt,angle,0,'YXZ')
      tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);mesh.setColorAt(i,new T.Color(c))
    })
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  scatter(geometry,grass,grassItems)
  scatter(new T.DodecahedronGeometry(1,1),stone,pebbles)
  scatter(new T.IcosahedronGeometry(1),petal,petals)
  const map=new T.TextureLoader().load('/art/woodland.png')
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=T.RepeatWrapping;map.repeat.x=4
  const woods=a.material('woods',0x819f98,{emissive:0x101c1d,map,side:T.BackSide})
  const horizon=a.mesh(scene,new T.CylinderGeometry(7,7,7,56,1,true),woods,0,1.81)
  horizon.castShadow=false
  const shine=paint(128,c=>{
    const grad=c.createRadialGradient(64,64,0,64,64,64)
    grad.addColorStop(0,'#ffe0acff');grad.addColorStop(.13,'#ffb352be')
    grad.addColorStop(.46,'#f5993552');grad.addColorStop(1,'#ef792000')
    c.fillStyle=grad;c.fillRect(0,0,128,128)
  })
  const light=new T.SpriteMaterial({map:shine,blending:T.AdditiveBlending,depthWrite:false,opacity:.66})
  for(const x of [-1.61,1.86]){
    const glow=new T.Sprite(light)
    glow.position.set(x,.34,-.99)
    glow.scale.setScalar(1.32)
    scene.add(glow)
  }
  const dust=new T.BufferGeometry(),dots=[]
  for(let i=0;i<155;i++)dots.push((random()-.5)*8,.19+random()*2,-1.32-random()*3)
  dust.setAttribute('position',new T.Float32BufferAttribute(dots,3))
  const sparkle=new T.PointsMaterial({color:0xffdd94,size:.053,map:shine,transparent:true,opacity:.73,depthWrite:false,blending:T.AdditiveBlending})
  const pollen=new T.Points(dust,sparkle)
  scene.add(pollen)
  return {update(t,close){
      light.opacity=close?.052:.56
      pollen.position.set(.13*Math.sin(t*.0005),.07*Math.sin(t*.0009),0)
    },
    dispose(){sparkle.dispose();light.dispose();shine.dispose();dust.dispose()}}
}
