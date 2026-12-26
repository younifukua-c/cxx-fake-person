import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {torchShadow}=await import('../src/render/torch-shadow.js')
const {bedroomDoors}=await import('../src/render/estate-bedroom-doors.js')
const {mainPassage}=await import('../src/core/bedroom-passages.js')
const {walkY}=await import('../src/core/walk-plane.js')

function setup(scene,plaster){
  const beam=new T.SpotLight(0xffffff,0,950,.3)
  scene.add(beam,beam.target)
  const update=torchShadow(scene,plaster,beam)
  const mask=scene.getObjectByName('Torch • sectioned partitions')
  return {beam,mask,update}
}

test('剖墙依然为手电遮光，窗洞透光，日光和画面不重复绘制墙板',()=>{
  const scene=new T.Scene(),partition=new T.Group(),plaster=new T.MeshPhongMaterial()
  scene.add(partition)
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),plaster,2)
  for(let i=0;i<2;i++)mesh.setMatrixAt(i,new T.Matrix4().makeScale(100,200,10).setPosition(i?90:-90,100,100))
  partition.add(mesh)
  partition.visible=false
  const {beam,mask,update}=setup(scene,plaster)
  beam.position.set(0,90,0)
  beam.target.position.set(0,90,100)
  update(true)
  const clear=beam.intensity
  assert.equal(clear,530000)
  assert.equal(mask.visible,true)
  assert.equal(beam.castShadow,true)
  assert.equal(mask.material.colorWrite||mask.material.depthWrite,false)
  mask.onBeforeShadow(null,null,null,new T.OrthographicCamera())
  assert.equal(mask.count,0)
  mask.onBeforeShadow(null,null,null,beam.shadow.camera)
  assert.equal(mask.count,2)
  mask.onAfterShadow()
  assert.equal(mask.count,0)
  beam.position.x=beam.target.position.x=90
  update(true)
  assert.ok(beam.intensity<clear*.1&&beam.intensity>0)
  assert.equal(beam.distance,950)
  beam.shadow.map={}
  update(false)
  assert.equal(beam.intensity,0)
  assert.equal(beam.shadow.needsUpdate,false)
  assert.equal(mask.visible,false)
})

test('卧室门口无假墙，门扇影随开合退入墙内',()=>{
  const scene=new T.Scene()
  const doors=bedroomDoors({scene,beam:(_p,_k,_c,x,y,z,w,h,d)=>new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z)})
  const {beam,update}=setup(scene)
  const base=scene.getObjectByName(mainPassage.name)
  const [x,y]=mainPassage.point()
  const hero={zone:'hall',x,y:walkY(x,y)}
  base.updateWorldMatrix(true,false)
  beam.position.set(14,100,-120).applyMatrix4(base.matrixWorld)
  beam.target.position.set(14,100,100).applyMatrix4(base.matrixWorld)
  doors(0)
  update(true)
  const closed=beam.intensity
  doors(.1,[hero])
  update(true)
  assert.ok(beam.intensity>closed*3)
  for(let i=2;i<20;i++)doors(i/10)
  update(true)
  assert.equal(beam.intensity,closed)
})
