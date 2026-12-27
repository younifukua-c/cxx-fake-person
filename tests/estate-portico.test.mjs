import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {centimeters,wallHeight} from '../src/core/home-scale.js'
import {homeWindows} from '../src/core/home-windows.js'
import {door} from '../src/core/property-space.js'
import {depth} from '../src/core/country-space.js'
import {porchEntry} from '../src/core/door-space.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {estateCraft,group}=await import('../src/render/estate-craft.js')
const {facade}=await import('../src/render/estate-facade.js')
const {portico}=await import('../src/render/estate-portico.js')

function craft(t){
  t.mock.method(T.TextureLoader.prototype,'load',file=>{
    const texture=new T.Texture()
    texture.name=file
    return texture
  })
  const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  const doc=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const a=estateCraft(new T.Scene())
    a.surfaces.linen=new T.MeshStandardMaterial()
    a.surfaces.windowGlass=new T.MeshStandardMaterial()
    return a
  }finally{
    if(doc)globalThis.document=doc
    else delete globalThis.document
  }
}

test('正篇外墙可整组剖开，三段木挂板同材质且窗洞贯通，烟囱独立，屋瓦留出山墙圆窗',t=>{
  const a=craft(t),house=facade(a)
  a.flush()
  const wall=house.getObjectByName('Chimney stack')
  assert.equal(house.getObjectByName('Parlour brickwork'),undefined)
  const roof=house.getObjectByName('Hipped roof')
  assert.equal(wall.material.map.colorSpace,T.SRGBColorSpace)
  assert.equal(wall.material.aoMap,wall.material.roughnessMap)
  for(const [channel,suffix] of [['map','diff'],['normalMap','nor_gl'],['aoMap','arm']]){
    const texture=wall.material[channel]
    assert.equal(texture.name,'/art/estate/oldbrick-'+suffix+'.webp')
    assert.equal(texture.wrapS,T.RepeatWrapping)
    if(channel!=='map')assert.equal(texture.colorSpace,T.NoColorSpace)
    const bytes=readFileSync(new URL('../public'+texture.name,import.meta.url))
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
  }
  house.updateMatrixWorld(true)
  const wood=house.children.filter(m=>m.material===a.surfaces.clapboard)
  const ray=new T.Raycaster()
  const siding=(x,y)=>{
    ray.set(house.localToWorld(new T.Vector3(x,y,32)),new T.Vector3(0,0,-1).transformDirection(house.matrixWorld))
    ray.far=35
    return ray.intersectObjects(wood,false).length>0
  }
  for(const {x,width} of Object.values(homeWindows).filter(w=>w.facade)){
    for(const side of [-1,1])assert.ok(siding(x+side*(width/2+19),156))
    for(const y of [51,267])assert.ok(siding(x,y))
    for(const y of [82,156,238])assert.ok(!siding(x,y))
  }
  assert.ok(siding(551,361))
  const entry=house.getObjectByName('Entrance siding')
  const hub=entry.getWorldPosition(new T.Vector3())
  assert.ok(Math.hypot(hub.x-door.hall[0],hub.z*depth-door.hall[1])<.01)
  assert.ok(Math.abs(entry.rotation.y+house.rotation.y-porchEntry.yaw)<.001)
  const pos=roof.geometry.attributes.position
  const rise=roof.parent.position.y
  let eaves=Infinity
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i)+rise,z=pos.getZ(i)
    assert.ok(Number.isFinite(x+y+z))
    if(z>50&&x<1100)eaves=Math.min(eaves,y)
    assert.ok(z<18||Math.hypot(x-551,y-wallHeight-16)>24)
  }
  assert.ok(eaves>centimeters(225)&&eaves<=wallHeight)
  assert.equal(a.scene.children.length,1)
  house.visible=false
  a.scene.traverseVisible(o=>assert.ok(!o.isMesh))
})

test('门廊原地保留三阶踏面和双柱，柱顶及横梁不穿瓦，左侧保持净空',t=>{
  const a=craft(t),p=group(a.scene),canopy=group(p,0,104,0)
  portico(a,p,canopy)
  a.flush()
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  p.updateMatrixWorld(true)
  for(let s=0;s<3;s++)for(const x of [-72,0,71]){
    ray.ray.origin.set(x,35,120+21*s)
    const top=ray.intersectObject(p)[0].point.y
    assert.ok(Math.abs(top+3+6*s)<.25)
  }
  const shaft=p.children.find(o=>o.geometry?.type==='LatheGeometry')
  assert.equal(shaft.count,2)
  const v=new T.Vector3(),mat=new T.Matrix4()
  for(const o of p.children.filter(o=>o.isInstancedMesh)){
    const pos=o.geometry.attributes.position
    for(let j=0;j<o.count;j++){
      o.getMatrixAt(j,mat)
      for(let k=0;k<pos.count;k++){
        v.fromBufferAttribute(pos,k).applyMatrix4(mat)
        assert.ok(v.y<0||v.y>254||v.x>0||v.x< -109)
        assert.ok(v.y<=376-Math.abs(v.x)*Math.tan(.4)+.1)
      }
    }
  }
})
