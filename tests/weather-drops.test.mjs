import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {wildflowers} from '../src/core/wildflowers.js'
import {yard,siteAt} from '../src/core/grounds.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {rainStrength,rainProfile,rainfall}=await import('../src/render/estate-rain.js')
const {fieldBlooms}=await import('../src/render/estate-wildflowers.js')

test('普通雨、骤雨和停雨共用实例，水圈、地表与屋顶各自随雨量变化',()=>{
  assert.equal(rainStrength(true),.4)
  assert.equal(rainStrength(false),0)
  assert.equal(rainStrength(-1),0)
  assert.equal(rainStrength(2),1)
  const calm=rainProfile(true),storm=rainProfile(1)
  assert.equal(calm.length,5.4)
  assert.ok(calm.width<storm.width*.4&&calm.density<.4&&storm.density===1)
  const root=new T.Group(),wet={value:.4}
  const update=rainfall(root,{wet,windTime:{value:0}},x=>({path:1,pool:x<1600?1:0}))
  update(0,0,false)
  const fields=['Slanting rain','Rain impacts','Grit spray','Seam spray'].map(n=>root.getObjectByName(n))
  assert.ok(fields.every(m=>m.visible&&m.geometry.instanceCount>0))
  const profile=fields.map(m=>m.geometry.instanceCount)
  wet.value=1
  update(10,30,true)
  assert.ok(fields.every((m,i)=>m.geometry.instanceCount>profile[i]))
  wet.value=0
  update(10,30,true)
  assert.ok(fields.every(m=>!m.visible&&m.geometry.instanceCount===0))
})

test('野花可达，折损保留根部，摘取仅隐藏该株花序，重新读档能恢复',()=>{
  const root=new T.Group(),update=fieldBlooms(root)
  assert.equal(root.children.length,4)
  for(const {x,y,id} of wildflowers){
    assert.ok(yard.walkable([x,y]),id)
    assert.equal(siteAt('yard',x,y),undefined,id)
  }
  const flower=root.getObjectByName('Field daisy'),count=flower.count
  const first=new T.Matrix4(),fallen=new T.Matrix4()
  flower.getMatrixAt(0,first)
  update({wildflowers:{'daisy-bed':'broken'}})
  flower.getMatrixAt(0,fallen)
  assert.notDeepEqual(first.elements,fallen.elements)
  assert.deepEqual(first.elements.slice(12),fallen.elements.slice(12))
  update({wildflowers:{'daisy-bed':'picked'}})
  assert.equal(flower.count,count-1)
  assert.equal(root.getObjectByName('Field basal').count,wildflowers.length)
  update({})
  assert.equal(flower.count,count)
})
