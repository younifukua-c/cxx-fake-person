import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':id,context)})
const {leafDetail,veinNormals}=await import('../src/render/leaf-detail.js')
const {bindLeaves,bindLeafShadow,showLeaves,sheetNormals,sheetColour}=await import('../src/render/leaf-master.js')
const {ShaderLib}=await import('three')

test('近景叶片和树影共用原图透明轮廓，离开时同时释放，远景法线保留',()=>{
  const mat={},shadow={},colour={},normal={}
  const controls=bindLeaves(mat,'woodland')
  bindLeafShadow(shadow,mat)
  const shader={uniforms:{},fragmentShader:ShaderLib.depth.fragmentShader}
  shadow.onBeforeCompile(shader)
  assert.ok(shader.fragmentShader.includes(sheetColour))
  assert.match(sheetColour,/diffuseColor\*=texture2D\(bladeColour,sourceUV\(vMapUv\)\)/)
  assert.match(sheetNormals(veinNormals),/vec3 mapN;[^]*bladeNormal[^]*else\s*\{[^]*normalMap[^]*veinAtlas[^]*\}\s*mapN.xy/)
  showLeaves(mat,colour,normal)
  assert.equal(shader.uniforms.sheetActive.value,1)
  assert.equal(shader.uniforms.bladeColour.value,colour)
  assert.equal(shader.uniforms.bladeColour,controls.bladeColour)
  showLeaves(mat)
  assert.equal(shader.uniforms.sheetActive.value,0)
  assert.equal(shader.uniforms.bladeColour.value,null)
  assert.equal(controls.bladeNormal.value,null)
})

test('远景和匆匆放大不请求细节，近看只解码一次，缩远渐隐并可回收',async()=>{
  let loads=0,disposed=0,closed=0
  const tile=leafDetail('woodland',async()=>{
    loads++
    return {dispose(){disposed++},image:{close(){closed++}}}
  })
  const now=performance.now()
  tile.visible(0,now)
  tile.visible(1,now+1)
  tile.visible(0,now+145)
  tile.visible(.65,now+220)
  assert.equal(loads,0)
  for(let i=0;i<300;i++)tile.visible(.65,now+430)
  assert.equal(loads,1)
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(tile.veins.value)
  tile.visible(.65,now+650)
  assert.equal(tile.weight.value,.65)
  tile.visible(0,now+710)
  assert.equal(tile.weight.value,0)
  assert.equal(loads,1)
  tile.dispose()
  assert.equal(disposed,1)
  assert.equal(closed,1)
  assert.equal(tile.veins.value,null)
  assert.match(veinNormals,/if\(veinWeight>0\.\)/)
})

test('慢帧连续绘制仍然能加载近景，离开后重新进入只算一次新停留',async()=>{
  let loads=0
  const tile=leafDetail('slow',async()=>{loads++;return {dispose(){}}})
  tile.visible(1,0,21)
  tile.visible(1,1300,29)
  assert.equal(loads,0)
  tile.visible(1,2600,30)
  assert.equal(loads,1)
  await new Promise(resolve=>setImmediate(resolve))
  tile.dispose()
})

test('镜头移出树冠后没有绘制回调也能回收，短时移回不会重复解码',async t=>{
  let now=0,alarm,retired=0,decoded=0
  t.mock.method(performance,'now',()=>now)
  t.mock.method(globalThis,'setTimeout',(fn,delay)=>{
    alarm={run:fn,at:now+delay}
    return 1
  })
  const tile=leafDetail('orchard',async()=>{
    decoded++
    return {dispose(){retired++}}
  })
  tile.visible(1)
  now=200
  tile.visible(1)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(alarm.at,8200)
  now=7800
  tile.visible(1)
  now=alarm.at
  alarm.run()
  assert.equal(alarm.at,15800)
  assert.equal(retired,0)
  assert.equal(decoded,1)
  now=alarm.at
  alarm.run()
  assert.equal(retired,1)
  assert.equal(tile.veins.value,null)
  assert.equal(tile.weight.value,0)
})

test('角色切换场景后到达的高精度资源不再占用显存',async()=>{
  let resolve,released=false
  const tile=leafDetail('a',()=>new Promise(done=>resolve=done))
  tile.visible(1,1)
  tile.visible(1,200)
  tile.dispose()
  resolve({dispose(){released=true}})
  await new Promise(done=>setImmediate(done))
  assert.equal(released,true)
  assert.equal(tile.veins.value,null)
})
