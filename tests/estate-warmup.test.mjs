import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {primeEstate} from '../src/render/estate-warmup.js'
import {meshBuffer} from '../src/render/mesh-buffer.js'

test('头模、遮蔽图和地形的解码保留每个字节',()=>{
  for(const original of [new Int16Array([-32577,2871,32767]),new Float32Array([.25,-3.8,1e3]),
    new Uint8Array([0,94,255,127,0]),new Uint16Array([62000,51])]){
    const encoded=Buffer.from(original.buffer).toString('base64')
    assert.deepEqual(meshBuffer(encoded,original.constructor),original)
  }
})

test('场景预热完毕或中断时都归还角色、保持材质并刷新正式镜头的阴影',async()=>{
  for(const interrupt of [false,true]){
    const scene=new T.Scene(),cell=new T.Group(),node=new T.Group()
    const skin=new T.Mesh(),glass=new T.Mesh(),mask=new T.MeshLambertMaterial()
    glass.material.transparent=true
    const original=skin.material,clear=glass.material
    const key=new T.DirectionalLight()
    key.castShadow=true
    scene.add(key)
    node.position.set(7,8,9)
    node.scale.set(2,3,4)
    node.visible=false
    cell.add(node);node.add(skin,glass)
    let passes=0,deletes=0
    const renderer={
      setSize(w,h,style){assert.deepEqual([w,h,style],[1672,941,false])},
      render(world){
        assert.equal(world,scene)
        assert.equal(node.parent,scene)
        assert.equal(node.visible,true)
        assert.equal(skin.material,passes===0?original:mask)
        assert.equal(glass.material,clear)
        key.shadow.needsUpdate=false
        if(++passes===2&&interrupt)throw Error('lost context')
      },
      getContext(){return {fenceSync:()=>1,flush(){},clientWaitSync:()=>1,TIMEOUT_EXPIRED:2,deleteSync(){deletes++}}}
    }
    const warm=primeEstate(renderer,scene,new T.Camera(),{width:1672,height:941},[node],mask)
    if(interrupt)await assert.rejects(warm,/lost context/)
    else await warm
    assert.equal(passes,2)
    assert.equal(deletes,interrupt?0:1)
    assert.deepEqual(node.position.toArray(),[7,8,9])
    assert.deepEqual(node.scale.toArray(),[2,3,4])
    assert.equal(node.parent,cell)
    assert.equal(skin.material,original)
    assert.equal(node.visible,false)
    assert.ok(key.shadow.needsUpdate)
  }
})
