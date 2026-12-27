import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {homeWindows} from '../src/core/home-windows.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {outdoorCulling}=await import('../src/render/eye-outdoor-culling.js')
const {estateCraft,depth}=await import('../src/render/estate-craft.js')
const {house}=await import('../src/render/estate-house.js')
const {facade}=await import('../src/render/estate-facade.js')
const {encloseHouse,upperLights}=await import('../src/render/eye-enclosure.js')
hook.deregister()

const hall={zone:'hall'},shadow={map:{},autoUpdate:false,needsUpdate:false}
const calm={wind:0}
function setup(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,16/9,1.7,7200)
  camera.position.set(0,160,0)
  const yard=new T.Group(),trees=new T.Group()
  yard.name='Courtyard'
  trees.name='Family orchard'
  scene.add(yard)
  yard.add(trees)
  const geometry=new T.SphereGeometry(10,64,32)
  function tree(x,z){
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial())
    mesh.position.set(x,160,z)
    mesh.castShadow=true
    trees.add(mesh)
    return mesh
  }
  return {scene,camera,tree,trees,geometry}
}

function panels(scene){
  const material=new T.MeshStandardMaterial()
  material.name='plaster'
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,2)
  for(const side of [-1,1])mesh.setMatrixAt(side>0?0:1,
    new T.Matrix4().makeScale(360,300,14).setPosition(side*240,150,-200))
  scene.add(mesh)
  return mesh
}

test('室内只隐藏完全遮住的远景，门缝、窗沿与墙前植物保留，收尾恢复原可见性',()=>{
  const {scene,camera,tree}=setup()
  const wall=panels(scene)
  const behind=tree(600,-1200),gap=tree(0,-1200),edge=tree(380,-1200),near=tree(70,-150)
  const absent=tree(-600,-1200)
  absent.visible=false
  const cull=outdoorCulling(scene)
  const view=()=>[behind,gap,edge,near,absent].map(m=>m.visible)
  cull(camera,hall,shadow,0,calm)
  assert.deepEqual(view(),[false,true,true,true,false])
  cull.restore()
  assert.deepEqual(view(),[true,true,true,true,false])
  wall.visible=false
  cull(camera,hall,shadow,1,calm)
  assert.equal(behind.visible,true)
  wall.visible=true
  wall.material.transparent=true
  cull(camera,hall,shadow,2,calm)
  assert.equal(behind.visible,true)
  wall.material.transparent=false
  wall.position.x=100
  cull(camera,hall,shadow,3,calm)
  assert.equal(behind.visible,true)
})

test('不遮投影更新帧、室外与飘落中的树叶，静风后才能重新裁掉整个树冠',()=>{
  const {scene,camera,tree}=setup()
  panels(scene)
  const crown=tree(600,-1200)
  crown.material.userData.deciduous='orchard'
  const cull=outdoorCulling(scene)
  for(const flag of [{needsUpdate:true},{autoUpdate:true},{map:null}]){
    cull(camera,hall,{...shadow,...flag},0,calm)
    assert.equal(crown.visible,true)
  }
  cull(camera,{zone:'yard'},shadow,0,calm)
  assert.equal(crown.visible,true)
  cull(camera,hall,shadow,1,{wind:1})
  assert.equal(crown.visible,true)
  cull(camera,hall,shadow,7,calm)
  assert.equal(crown.visible,true)
  cull(camera,hall,shadow,10,calm)
  assert.equal(crown.visible,false)
  cull.restore()
  assert.equal(crown.visible,true)
})

test('实例换位置或转头之后重新判断，房间内的动态物体不参与剔除',()=>{
  const {scene,camera,tree,trees,geometry}=setup()
  panels(scene)
  const grass=new T.InstancedMesh(geometry,new T.MeshStandardMaterial(),1)
  grass.setMatrixAt(0,new T.Matrix4().makeTranslation(-600,160,-1200))
  trees.add(grass)
  const tool=tree(600,-1200)
  scene.add(tool)
  const cull=outdoorCulling(scene)
  cull(camera,hall,shadow,0,calm)
  assert.equal(grass.visible,false)
  assert.equal(tool.visible,true)
  grass.setMatrixAt(0,new T.Matrix4().makeTranslation(0,160,-1200))
  grass.instanceMatrix.needsUpdate=true
  cull(camera,hall,shadow,1,calm)
  assert.equal(grass.visible,true)
  camera.rotation.y=Math.PI
  cull(camera,hall,shadow,2,calm)
  assert.equal(grass.visible,false)
  camera.rotation.y=0
  cull(camera,hall,shadow,3,calm)
  assert.equal(grass.visible,true)
})

test('冷启动按批测量，尚未计算的整片草地保持可见',()=>{
  const {scene,camera,trees}=setup()
  panels(scene)
  const geometry=new T.PlaneGeometry(5,10),groups=[]
  for(const x of [-700,700]){
    const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial(),1800)
    mesh.position.set(x,120,-1200)
    trees.add(mesh)
    groups.push(mesh)
  }
  const cull=outdoorCulling(scene)
  cull(camera,hall,shadow,0,calm)
  assert.deepEqual(groups.map(m=>m.visible),[false,true])
  cull(camera,hall,shadow,.016,calm)
  assert.deepEqual(groups.map(m=>m.visible),[false,false])
  cull.restore()
  assert.deepEqual(groups.map(m=>m.visible),[true,true])
})

test('正篇门厅斜墙的真实窗洞、高窗和两侧实墙分开判定',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const original=globalThis.document
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},
    {get:(o,k)=>k in o?o[k]:()=>ctx})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const {scene,camera,tree}=setup()
  scene.fog=new T.Fog(0x92b5bd,2020,5280)
  const a=estateCraft(scene)
  house(a)
  facade(a)
  a.flush()
  encloseHouse(scene,a)
  const opening=homeWindows.entryWindow
  const [x,y,u,v]=opening.wall
  const axis=new T.Vector3(u-x,0,(v-y)/depth).normalize()
  const out=new T.Vector3(-axis.z,0,axis.x)
  const center=new T.Vector3(opening.point[0],160,opening.point[1]/depth)
  camera.position.copy(center).addScaledVector(out,-165)
  function beyond(offset,h){
    const mesh=tree(0,0)
    const site=center.clone().addScaledVector(axis,offset)
    site.y=h
    mesh.position.lerpVectors(camera.position,site,10)
    return mesh
  }
  const high=upperLights.find(w=>w.id===opening.id)
  const window=beyond(0,160),above=beyond(0,(high.low+high.high)/2)
  const inner=beyond(-145,160),outer=beyond(145,160)
  const cull=outdoorCulling(scene)
  camera.lookAt(center)
  cull(camera,hall,shadow,0,calm)
  assert.equal(window.visible,true)
  assert.equal(inner.visible,false)
  assert.equal(outer.visible,false)
  camera.lookAt(above.position)
  cull(camera,hall,shadow,1,calm)
  assert.equal(above.visible,true)
  cull.restore()
})
