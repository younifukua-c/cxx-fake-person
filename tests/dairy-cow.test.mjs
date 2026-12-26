import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import test from 'node:test'
import {MeshStandardMaterial,Object3D,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

registerHooks({resolve:(key,ctx,next)=>next(key==='/three/three.module.js'?'three':key,ctx)})
const {dairyCow,dairyPen}=await import('../src/render/dairy-cow.js')

test('奶牛抬头、俯身、啃草和回正时四蹄着地，低头时口鼻前伸到草堆',async()=>{
  const loader=new GLTFLoader()
  // Use the actual skin and animation clips without decoding browser textures.
  loader.register(()=>({name:'geometry-only',loadMaterial:()=>Promise.resolve(new MeshStandardMaterial())}))
  const data=await readFile(new URL('../public/art/estate/dairy.glb',import.meta.url))
  const {scene,animations}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  const feed=dairyCow(scene,animations)
  const {x,z,yaw,units,length,hayX,hayZ}=dairyPen
  const pen=new Object3D()
  pen.position.set(x,3,z)
  pen.rotation.y=yaw
  pen.scale.set(units,units,units*length)
  pen.updateMatrix()
  const bone=name=>scene.getObjectByName(name)
  const head=bone('head'),mesh=bone('dairy-cow')
  const {position,skinIndex}=mesh.geometry.attributes
  const {bones,boneInverses}=mesh.skeleton
  const skull=boneInverses[bones.indexOf(head)]
  const snout=[],point=new Vector3()
  for(let i=0;i<position.count;i++){
    if(!['jaw','head'].includes(bones[skinIndex.getX(i)].name))continue
    if(point.fromBufferAttribute(position,i).applyMatrix4(skull).y>.44)snout.push(i)
  }
  assert.ok(snout.length>20)
  const hooves=bones.filter(b=>b.name.includes('_hoof_'))
  assert.equal(hooves.length,4)
  const soles=hooves.map(hoof=>{
    const points=[]
    for(let i=0;i<position.count;i++)if(bones[skinIndex.getX(i)]===hoof)points.push(i)
    return points
  })
  const bottom=points=>points.reduce((min,i)=>Math.min(min,mesh.getVertexPosition(i,point).y),Infinity)
  let highest=-Infinity,lowest=Infinity,forageLow=Infinity,forageHigh=-Infinity
  const centre=new Vector3()
  for(let i=0;i<=170;i++){
    const t=i/10
    feed(t)
    scene.updateMatrixWorld(true)
    const feet=soles.map(bottom)
    highest=Math.max(highest,...feet);lowest=Math.min(lowest,...feet)
    centre.set(0,0,0)
    for(const j of snout){
      mesh.getVertexPosition(j,point).applyMatrix4(pen.matrix)
      if(point.y<55)assert.ok(point.z<135,'口鼻碰到前围栏')
      centre.add(point)
    }
    centre.divideScalar(snout.length)
    if(t>=4.3&&t<=10.8){
      assert.ok(Math.hypot(centre.x-hayX,centre.z-hayZ)<15,'鼻端偏离草料')
      const h=bottom(snout)
      forageLow=Math.min(forageLow,h);forageHigh=Math.max(forageHigh,h)
    }
    if(t<=2.2||t>=13)assert.ok(head.getWorldPosition(point).y>1.5)
  }
  assert.ok(lowest>-.005&&highest<.005,`hoof range ${lowest}..${highest}`)
  assert.ok(forageLow>.05&&forageHigh<.22,`muzzle range ${forageLow}..${forageHigh}`)
})
