import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {fruitTrees,fruitStage,fruitPoint} from '../src/core/orchard.js'
import {treeAt} from '../src/core/tree-work.js'
import {woodType} from '../src/core/timber.js'
import {depth} from '../src/core/country-space.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {orchardCrown}=await import('../src/render/orchard-wood.js')
const {estateCraft}=await import('../src/render/estate-craft.js')
const {appleForm}=await import('../src/render/estate-fruit.js')

test('the foreground cherry leader does not consume ground clicks or block any individual spur',()=>{
  const state={life:{},day:1}
  const approach=treeAt(state,-561,1055,1.7)
  assert.equal(approach,undefined)
  for(const tree of fruitTrees){
    assert.equal(treeAt(state,tree.x,tree.y-42,1.7)?.tree,tree)
    for(const f of tree.fruit){
      const target=fruitPoint(f)
      assert.equal(treeAt(state,...target,5)?.fruit,f)
      if(f.height>225*1.13)assert.ok(f.support,f.id)
    }
  }
})

test('actual orchard envelopes, wind and leaf batches survive the harvest and felling cycle',t=>{
  const before=globalThis.document
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document})
  globalThis.document={createElement:()=>({getContext:()=>({
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
  })})}
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const grove=new T.Group(),a=estateCraft(grove)
  const tick=orchardCrown(a,grove,appleForm(),-3)
  a.flush()
  const life={timber:{cuts:{},revision:0},orchard:{picked:{},revision:0}}
  tick(life,1)
  const heights={}
  for(const tree of fruitTrees){
    const root=grove.getObjectByName(tree.label)
    const leaves=root.children.filter(m=>m.material===a.surfaces.pipLeaf)
    const box=new T.Box3().setFromObject(root)
    const height=box.max.y-root.position.y
    heights[tree.id]=Number((height*.008).toFixed(2))
    assert.ok(Math.abs(height-tree.height)<tree.height*.06,tree.label+' '+height)
    assert.ok(root.children.some(m=>m.material?.userData.windKind==='orchard'))
    assert.ok(leaves.length<=4)
    assert.ok(leaves.reduce((sum,m)=>sum+m.count,0)>2000)
    assert.ok(leaves.every(m=>m.castShadow&&m.receiveShadow&&m.isInstancedMesh))
    assert.equal(root.position.z,tree.y/depth)
    assert.ok(tree.fruit.every(f=>fruitStage(life,1,f)!=='gone'))
    life.timber.cuts[tree.id]=1
    life.timber.revision++
    tick(life,1)
    assert.ok(!root.visible)
    tick(life,1+woodType(tree)[1])
    assert.ok(root.visible&&root.scale.y===1)
    delete life.timber.cuts[tree.id]
    life.timber.revision++
    tick(life,1)
  }
  t.diagnostic(JSON.stringify(heights))
  assert.ok(heights.peach<heights.fuji&&heights.fuji<heights.bartlett&&heights.bartlett<heights.cherry)
})
