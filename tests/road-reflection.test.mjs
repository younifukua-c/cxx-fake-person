import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hooks=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {rainFinish}=await import('../src/render/estate-weather.js')
hooks.deregister()

function roadShader(){
  const ground=()=>new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()})
  const wet={value:0},road=ground()
  const lights=Array.from({length:10},()=>new T.PointLight(0xffb766,0,525))
  const update=rainFinish({surfaces:{road,earth:ground(),litter:ground()}},lights,wet)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  road.onBeforeCompile(shader)
  return {shader,wet,lights,update}
}

test('dry road skips only reflected light and ripple sampling, using a uniform branch in both stages',()=>{
  const {shader,wet,update}=roadShader()
  const {vertexShader:vertex,fragmentShader:fragment,uniforms}=shader
  for(const source of [vertex,fragment])assert.equal(source.match(/uniform float rainWet;/g)?.length,1)
  assert.match(vertex,/leafUV=litterCoord\*litterRepeat;\s*gleam=0\.;\s*if\(rainWet!=0\.\)\{\s*vec3 pathPos=/)
  assert.match(fragment,/float pool=rainWet\*usePath\*/)
  assert.match(fragment,/if\(rainWet!=0\.\)\{\s*float ripple=texture2D\(clay,[^{}]+float shimmer=[^{}]+outgoingLight\+=pool\*[^{}]+gleam\);\s*\}\s*#include <opaque_fragment>/)
  assert.equal(uniforms.rainWet,wet)
  // A shower has ended. Even the thinnest remaining film still reflects.
  for(const amount of [0,.61,.000000013,0]){
    wet.value=amount
    update()
    assert.equal(uniforms.rainWet.value,amount)
  }
})

test('road gleam preserves every nonzero spill in slot order, including a dimming lamp',()=>{
  const {shader,lights,wet,update}=roadShader()
  wet.value=.37
  assert.match(shader.vertexShader,/for\(int i=0;i<10;i\+\+\)\{\s*if\(lanternPowers\[i\]!=0\.\)\{\s*vec3 bulb=lanternPositions\[i\];[^{}]*gleam\+=exp\(-dot\(q,q\)\)\*\.97\*lanternPowers\[i\];\s*\}/)
  const powers=shader.uniforms.lanternPowers.value
  lights[0].intensity=145000
  lights[3].userData.spill=.0001
  lights[6].intensity=72500
  lights[9].intensity=145000
  lights[9].visible=false
  update()
  assert.deepEqual(powers,[1,0,0,.0001/145000,0,0,.5,0,0,0])
  lights[0].userData.spill=0
  lights[3].userData.spill=0
  lights[6].intensity=0
  update()
  assert.deepEqual(powers,Array(10).fill(0))
})
