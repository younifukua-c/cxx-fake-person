import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import * as T from 'three'
import {fruitStage,fruitTrees} from '../src/core/orchard.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {appleForm,fruitSkin}=await import('../src/render/estate-fruit.js')
const {fruitCrop,fruitInHand}=await import('../src/render/orchard-fruit.js')

test('the scanned apple keeps its calyx, stalk socket, UV charts and local pivot',()=>{
  const apple=appleForm()
  const {position,normal,uv}=apple.attributes
  assert.equal(normal.count,position.count)
  assert.equal(uv.count,position.count)
  assert.ok(apple.index.count/3<=1500)
  assert.ok(apple.index.array.every(i=>i<position.count))
  assert.ok(uv.array.every(n=>n>=0&&n<=1))
  apple.computeBoundingBox()
  const box=apple.boundingBox
  assert.ok(box.min.y<-.85&&box.max.y>.85)
  assert.ok(Math.abs(box.min.x+box.max.x)<.05)
  const ray=new T.Raycaster(new T.Vector3(0,2,0),new T.Vector3(0,-1,0))
  const [socket]=ray.intersectObject(new T.Mesh(apple))
  assert.ok(socket.point.y>.38&&socket.point.y<.68)
})

test('picking retains tree variety, scale, peel and stem with a separate pear skin',t=>{
  const requested=[]
  t.mock.method(T.TextureLoader.prototype,'load',url=>{
    requested.push(url)
    return new T.Texture()
  })
  const bowl=fruitSkin(0xbe3414)
  const build=fruitCrop({},appleForm())
  for(const tree of fruitTrees){
    const root=new T.Group()
    build(root,new T.Group(),tree)({},1)
    const crop=root.getObjectByName(tree.id+' crop')
    const f=tree.fruit[0],hand=fruitInHand(f,fruitStage({},1,f))
    const matrix=new T.Matrix4(),scale=new T.Vector3()
    crop.getMatrixAt(0,matrix)
    matrix.decompose(new T.Vector3(),new T.Quaternion(),scale)
    assert.ok(hand.scale.distanceTo(scale)<.00001)
    const tint=new T.Color()
    crop.getColorAt(0,tint)
    assert.deepEqual(tint.toArray().map(Math.fround),hand.material.color.toArray().map(Math.fround))
    assert.equal(hand.geometry,crop.geometry)
    assert.equal(hand.children.length,1)
    if(tree.species==='pear'){
      assert.equal(crop.material.map,hand.material.map)
      assert.notEqual(crop.material.map,bowl.map)
      assert.equal(crop.material.bumpMap,crop.material.map)
      assert.equal(crop.material.normalMap,null)
      continue
    }
    for(const key of ['map','normalMap','roughnessMap']){
      assert.equal(crop.material[key],bowl[key])
      assert.equal(hand.material[key],bowl[key])
    }
  }
  assert.equal(requested.length,4)
  assert.equal(requested.filter(path=>path.endsWith('pome-pear-diff.webp')).length,1)
})
