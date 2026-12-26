import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {kitchenLayout} from '../src/core/kitchen-layout.js'

test('stove, extractor and their lights stay coupled to cooking, independent of room switches',async t=>{
  const aliases={
    '/three/three.module.js':'three',
    '/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'
  }
  const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
  t.after(()=>hook.deregister())
  const {estateCraft,project}=await import('../src/render/estate-craft.js')
  const {kitchenAndBath}=await import('../src/render/estate-kitchen.js')
  const {batchFittings}=await import('../src/render/estate-batches.js')
  const {houseLights}=await import('../src/render/house-lights.js')
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{delete globalThis.document})
  const scene=new T.Scene(),a=estateCraft(scene)
  const change=kitchenAndBath(a)
  a.flush()
  batchFittings(scene)
  const range=scene.getObjectByName('Farmhouse kitchen')
  const hood=range.getObjectByName('Range hood')
  const jets=range.getObjectByName('Burner jets')
  const pointer=range.getObjectByName('Centre burner setting')
  const home=project(range.localToWorld(new T.Vector3(0,91,0)))
  assert.deepEqual(home.map(Math.round),kitchenLayout.pot)
  const metal=hood.children.find(o=>o.material===a.surfaces.satin&&o.geometry.type==='BufferGeometry')
  const skin=metal.geometry
  skin.computeBoundingBox()
  const {max,min}=skin.boundingBox
  assert.ok(min.y>91+30&&max.y>245)
  assert.ok(max.x>=48&&min.x<=-48)
  for(const attr of Object.values(skin.attributes))assert.ok(attr.array.every(Number.isFinite))
  assert.equal(jets.children.find(o=>o.material===a.surfaces.flame).count,32)
  const bulbs=[]
  range.traverse(o=>{if(o.isPointLight)bulbs.push({bulb:o,at:new T.Vector3()})})
  assert.equal(bulbs.length,2)
  const switches=houseLights(a,bulbs)
  const props={life:{}}
  for(const cook of [false,true,true,false]){
    change(cook)
    switches(props,[],1)
    assert.deepEqual(props.fixtures,[])
    assert.equal(jets.visible,cook)
    assert.equal(pointer.rotation.z!==0,cook)
    assert.equal(hood.children.find(o=>o.isPointLight).intensity>0,cook)
  }
})
