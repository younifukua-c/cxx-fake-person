import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import * as T from 'three'
import {fruitTrees} from '../src/core/orchard.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {handFruit}=await import('../src/render/hand-fruit.js')

test('each bite exposes more flesh without altering another spur or disposing shared geometry',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  for(const tree of fruitTrees){
    const spur=tree.fruit[0],stage='overripe'
    const group=new T.Group(),held=handFruit(group,{sourceId:spur.id,stage})
    const mesh=group.children[0],source=mesh.geometry,peel=mesh.material
    const original=source.attributes.position.array.slice()
    let disposed=false,lastCount=0
    const flag=()=>{disposed=true}
    source.addEventListener('dispose',flag)
    assert.equal(held.radius,spur.size*.97)
    for(const portion of [2/3,1/3]){
      held.update({portion})
      const cut=mesh.geometry
      assert.notEqual(cut,source)
      assert.equal(mesh.material[0],peel)
      assert.equal(cut.index.count,source.index.count)
      assert.ok(cut.groups[1].count>lastCount,tree.id)
      lastCount=cut.groups[1].count
      assert.ok(cut.attributes.normal.array.every(Number.isFinite))
      held.update({portion})
      assert.equal(mesh.geometry,cut)
    }
    held.dispose()
    source.removeEventListener('dispose',flag)
    assert.ok(!disposed)
    assert.deepEqual(source.attributes.position.array,original)
    assert.equal(group.children.length,0)
  }
})
