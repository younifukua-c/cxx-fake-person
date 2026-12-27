import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {nearbyDetails}=await import('../src/render/eye-detail-nearby.js')

test('开场只预热同场最近一套人物的可见衣料，不改原角色、场景和队列',async()=>{
  const loaded=[],compiled=[],uploaded=[],texture=new T.Texture({width:128})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const field={scene,camera,renderer:{
    async compileAsync(group,view,world){
      assert.equal(view,camera)
      assert.equal(world,scene)
      group.traverse(o=>{if(o.isMesh)compiled.push(o.name)})
    },
    initTexture(map){uploaded.push(map)}
  }}
  nearbyDetails(field,async key=>{
    const root=new T.Group()
    const coat=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:texture}))
    const hidden=new T.Group()
    coat.name=key
    hidden.visible=false
    hidden.add(new T.Mesh())
    root.add(coat,hidden)
    loaded.push(root)
    return {root}
  })
  const person=(model,x,zone='hall')=>({profile:{appearance:{model}},x,y:0,zone})
  const hero=person('hero',0)
  const cast=[hero,person('far',390),person('a',12),person('b',50),person('a',20),person('other',1,'yard'),
    {...person('away',3),absent:true},{...person('private',4),private:true}]
  const before=structuredClone(cast)
  await field.prepareNearby(cast,hero)
  await field.prepareNearby(cast,hero)
  assert.deepEqual(cast,before)
  assert.deepEqual(compiled,['a'])
  assert.deepEqual(uploaded,[texture])
  assert.equal(scene.children.length,0)
  for(const root of loaded)assert.equal(root.children[0].parent,root)
})
