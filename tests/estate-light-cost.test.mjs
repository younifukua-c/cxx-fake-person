import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js'

const hooks=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {installEstateLightCost}=await import('../src/render/estate-light-cost.js')
const {faceLight}=await import('../src/render/face-light.js')
const {wearRain}=await import('../src/render/wet-clothing.js')
const {leafSurface}=await import('../src/render/leaf-surface.js')
hooks.deregister()

// Capture the sources sent by Three's WebGLProgram, without any browser,
// driver or GPU. The fake only records the final shaderSource calls.
function recorder(){
  const output={}
  const gl={
    VERTEX_SHADER:'vertex',FRAGMENT_SHADER:'fragment',
    createProgram:()=>({}),createShader:type=>({type}),
    shaderSource(shader,text){assert.equal(this,gl);output[shader.type]=text},
    compileShader(){},attachShader(){},linkProgram(){},bindAttribLocation(){}
  }
  const renderer={getContext:()=>gl}
  function build(mat,changes={},dist=true){
    const id=mat.isMeshPhysicalMaterial?'physical':mat.isMeshStandardMaterial?'standard':'phong'
    const shader={...T.ShaderLib[id],uniforms:{},shaderType:mat.type,shaderName:mat.name,
      precision:'highp',defines:{},toneMapping:T.NoToneMapping,outputColorSpace:T.SRGBColorSpace,
      shadowMapEnabled:true,shadowMapType:T.PCFShadowMap,envMapCubeUVHeight:null,
      numPointLights:10,numPointLightShadows:0,numDirLights:2,numDirLightShadows:1,
      numHemiLights:1,numRectAreaLights:0,numSpotLights:0,numSpotLightShadows:0,
      numSpotLightMaps:0,numSpotLightShadowsWithMaps:0,...changes}
    mat.onBeforeCompile(shader,renderer)
    // Check the compact distributed chunks as well as the source edition.
    if(dist)for(const key of ['lights_pars_begin','lights_fragment_begin'])
      shader.fragmentShader=shader.fragmentShader.replace('#include <'+key+'>',T.ShaderChunk[key])
    new WebGLProgram(renderer,mat.customProgramCacheKey(),shader,{})
    return {...output}
  }
  return {renderer,gl,output,build}
}

const first='if ( pointLight.color != vec3( 0.0 ) ) { '
const second='if ( directLight.visible ) { '
function compare(original,changed){
  assert.equal(changed.vertex,original.vertex)
  const source=changed.fragment
  assert.equal(source.split(first).length,11)
  assert.equal(source.split(second).length,11)
  const undo=source.replaceAll(first,'').replaceAll(second,'')
    .replaceAll('material, reflectedLight ); } }','material, reflectedLight );')
  assert.equal(undo===original.fragment,true,'non-guard text changed')
}

test('ten point slots skip only zero contribution after actual r180 expansion, without changing any other source',()=>{
  const original=recorder(),game=recorder()
  const read=installEstateLightCost(game.renderer)
  assert.equal(read,installEstateLightCost(game.renderer))
  for(const mat of [new T.MeshStandardMaterial(),new T.MeshPhysicalMaterial(),new T.MeshPhongMaterial()]){
    const key=mat.customProgramCacheKey()
    for(const compact of [true,false]){
      const reference=original.build(mat,{},compact)
      compare(reference,game.build(mat,{},compact))
      assert.equal(original.build(mat,{},compact).fragment===reference.fragment,true)
    }
    assert.equal(mat.customProgramCacheKey(),key)
  }
  assert.deepEqual(read(),{eligible:6,patched:6,guards:60})
})

test('later custom face, leaf transmission and wet sleeve lighting reach the same guards and keep their cache keys',t=>{
  const game=recorder(),plain=recorder()
  const read=installEstateLightCost(game.renderer)
  const face=new T.MeshStandardMaterial()
  face.onBeforeCompile=faceLight
  const sleeve=new T.Mesh(new T.BufferGeometry(),new T.MeshPhongMaterial())
  sleeve.geometry.setAttribute('tailoring',new T.Float32BufferAttribute([0,0,0,0],4))
  wearRain(sleeve,{id:'dad'})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const leaf=leafSurface({},'woodland')
  for(const [mat,term] of [[face,'faceDiagonals'],[sleeve.material,'rainCloth'],[leaf,'transmitted']]){
    const key=mat.customProgramCacheKey(),compile=mat.onBeforeCompile
    const before=plain.build(mat)
    assert.ok(before.fragment.includes(term),term)
    compare(before,game.build(mat))
    assert.equal(mat.onBeforeCompile,compile)
    assert.equal(mat.customProgramCacheKey(),key)
  }
  assert.deepEqual(read(),{eligible:3,patched:3,guards:30})
})

test('incompatible loops, other light counts, point shadows and repeated uploads pass through intact',()=>{
  const game=recorder(),plain=recorder(),mat=new T.MeshStandardMaterial()
  const read=installEstateLightCost(game.renderer)
  for(const values of [{numPointLights:0},{numPointLights:9},{numPointLights:11},{numPointLightShadows:1}]){
    assert.equal(game.build(mat,values).fragment===plain.build(mat,values).fragment,true)
  }
  const shader={type:'fragment'}
  const custom=plain.build(mat).fragment.replace('pointLight = pointLights[ 7 ];','pointLight = pointLights[ 8 ];')
  game.gl.shaderSource(shader,custom)
  assert.equal(game.output.fragment===custom,true)
  const drift=plain.build(mat).fragment.replace('getPointLightInfo( pointLight,','getPointLightInfo(  pointLight,')
  game.gl.shaderSource(shader,drift)
  assert.equal(game.output.fragment===drift,true)
  const once=game.build(mat).fragment
  game.gl.shaderSource(shader,once)
  assert.equal(game.output.fragment===once,true)
  assert.equal(read().patched,1)
  const frozen=recorder()
  Object.freeze(frozen.gl)
  const inert=installEstateLightCost(frozen.renderer)
  assert.equal(frozen.build(mat).fragment===plain.build(mat).fragment,true)
  assert.equal(inert().patched,0)
})
