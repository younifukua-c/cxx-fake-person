import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {clothesLoad,soakClothes} from '../src/core/clothing-weather.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {wearRain}=await import('../src/render/wet-clothing.js')

test('rain reaches the face of the cloth first and weight persists during drying',()=>{
  const p={zone:'yard'}
  assert.equal(clothesLoad(p),0)
  const wet=soakClothes(p,2,true)
  assert.ok(wet.surface>wet.lining&&wet.lining>0&&wet.surface<1)
  const first=clothesLoad(p)
  soakClothes(p,33,true)
  const heavy=clothesLoad(p)
  assert.ok(heavy>first&&heavy<1)
  p.zone='hall'
  soakClothes(p,12,true)
  assert.equal(p.rainExposure,0)
  assert.ok(wet.surface<wet.lining&&clothesLoad(p)<heavy&&clothesLoad(p)>0)
  soakClothes(p,480,false)
  assert.ok(clothesLoad(p)<.001)
})

test('exposure is bounded, gradual and independent of simulation subdivisions',()=>{
  const p={zone:'yard'},q={zone:'yard'}
  for(const [rain,shelter] of [[1,.35],[.7,1],[1.1,0],[0,0]]){
    soakClothes(p,9,rain,shelter)
    for(let i=0;i<540;i++)soakClothes(q,1/60,rain,shelter)
    for(const key of ['surface','lining']){
      assert.ok(Math.abs(p.clothing[key]-q.clothing[key])<1e-12)
    }
  }
  for(const p of [{zone:'outside',private:true},{zone:'yard',absent:true},{zone:'hall'}]){
    soakClothes(p,100,true)
    assert.equal(clothesLoad(p),0)
  }
  const dry={zone:'outside'}
  soakClothes(dry,100,true,true)
  assert.equal(clothesLoad(dry),0)
  soakClothes(dry,30,true,.65)
  assert.ok(clothesLoad(dry)>0&&clothesLoad(dry)<.35)
})

test('the hero and other residents retain separate clothing state in existing checkpoints',()=>{
  const world=newHousehold(3),s=estate(world)
  initLife(s,world)
  const hero=world.player.person
  const guest=world.people.gu.person
  soakClothes(guest,26,true,0,s.people[guest.id])
  soakClothes(hero,26,true,0,s.people[hero.id])
  assert.ok(clothesLoad(guest)>.4)
  assert.equal(clothesLoad(hero),0)
  const save=JSON.parse(JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{})))
  delete save.estate.people[hero.id].clothing
  const restored=restoreWorld(save)
  for(const person of restored.all)soakClothes(person,0,true,0,save.estate.people[person.id])
  assert.deepEqual(restored.people.gu.person.clothing,guest.clothing)
  assert.equal(clothesLoad(restored.player.person),0)
  assert.notEqual(restored.player.person.clothing,restored.people.gu.person.clothing)
})

test('only tailored panels receive the isolated rain shader; dry actors keep their original maps',()=>{
  const atlas=new T.Texture()
  const cloth=new T.MeshPhongMaterial({map:atlas})
  cloth.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 tailoring;\n'+shader.vertexShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','// source panel')
  }
  const panel=new T.BufferGeometry()
  panel.setAttribute('tailoring',new T.Float32BufferAttribute([0,0,1],3))
  function actor(){
    const node=new T.Group()
    node.add(new T.Mesh(panel,cloth),new T.Mesh(panel,cloth),new T.Mesh(new T.BufferGeometry(),cloth))
    return node
  }
  function shaderFor(mat){
    const {vertexShader,fragmentShader}=T.ShaderLib.phong
    const shader={uniforms:{},vertexShader,fragmentShader}
    mat.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/attribute vec3 tailoring/)
    assert.match(shader.vertexShader,/transformed-=gravity/)
    assert.match(shader.fragmentShader,/source panel/)
    assert.match(shader.fragmentShader,/material\.specularShininess/)
    assert.match(shader.fragmentShader,/float imprint/)
    return shader
  }
  const wet=actor(),dry=actor(),p={id:'guest',zone:'outside'}
  soakClothes(p,20,true)
  wearRain(wet,p,8)
  wearRain(dry,{id:'host',zone:'hall'},8)
  const material=wet.children[0].material
  assert.equal(material,wet.children[1].material)
  assert.equal(material.map,atlas)
  assert.equal(wet.children[2].material,cloth)
  assert.notEqual(material,cloth)
  const other=dry.children[0].material
  assert.notEqual(other,material)
  assert.equal(other.customProgramCacheKey(),material.customProgramCacheKey())
  const shader=shaderFor(material),peer=shaderFor(other)
  const rain=shader.uniforms.rainCloth.value
  assert.equal(rain.z,1)
  assert.equal(peer.uniforms.rainCloth.value.x,0)
  assert.equal(shader.uniforms.rainFrame.value.z,clothesLoad(p))
  soakClothes(p,8,true,true)
  wearRain(wet,p,16)
  assert.equal(wet.children[0].material,material)
  assert.equal(rain.z,0)
  assert.equal(rain.w,16)
  assert.equal(peer.uniforms.rainCloth.value.w,8)
})

test('daily cloth keeps dry fibre roughness and wet reflections in the physical light pass',async()=>{
  const {tailoredPanel,registerWeave}=await import('../src/render/garment-surface.js')
  const yarn=new T.Texture(),src=tailoredPanel(new T.Texture(),yarn,true)
  const geo=new T.PlaneGeometry()
  geo.setAttribute('tailoring',new T.Float32BufferAttribute(new Float32Array(12),3))
  registerWeave(geo,true,'arm')
  assert.ok(geo.attributes.woven.array.every(w=>w===1))
  const node=new T.Mesh(geo,src)
  wearRain(node,{id:'keeper'},1)
  const mat=node.material
  assert.ok(mat.isMeshStandardMaterial)
  assert.equal(mat.normalMap,yarn)
  assert.notEqual(mat,src)
  const {vertexShader,fragmentShader}=T.ShaderLib.standard
  const shader={uniforms:{},vertexShader,fragmentShader}
  mat.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/wovenWeight=woven/)
  assert.match(shader.fragmentShader,/roughnessFactor=mix/)
  assert.match(shader.fragmentShader,/material.specularColor\*=/)
  assert.ok(shader.fragmentShader.indexOf('float soaked')<shader.fragmentShader.indexOf('#include <lights_physical_fragment>'))
  assert.doesNotMatch(shader.fragmentShader,/outgoingLight\+=|specularShininess/)
  assert.equal(shader.uniforms.rainCloth.value.x,0)
  wearRain(node,{id:'keeper',clothing:{surface:.9,lining:.21}},2)
  assert.equal(shader.uniforms.rainCloth.value.x,.9)
  registerWeave(geo,true,'sleeve')
  assert.ok(geo.attributes.woven.array.every(w=>w===0))
})

test('daily face and thin foliage use the shadowed light, with no constant fill colour',async()=>{
  const {skinLighting}=await import('../src/render/daily-skin.js')
  const {woodlandLeaf}=await import('../src/render/leaf-surface.js')
  const {fragmentShader}=T.ShaderLib.standard,damp={value:.4}
  const skin={uniforms:{},fragmentShader}
  skinLighting(skin,damp)
  assert.equal(skin.uniforms.faceDamp,damp)
  assert.match(skin.fragmentShader,/directLight.color\*wrapped/)
  assert.doesNotMatch(skin.fragmentShader,/outgoingLight\s*\+=/)
  const a={},load=T.TextureLoader.prototype.load
  try{
    T.TextureLoader.prototype.load=()=>new T.Texture()
    const leaf=woodlandLeaf(a),other=woodlandLeaf(a),shader={fragmentShader,vertexShader:T.ShaderLib.standard.vertexShader,uniforms:{}}
    assert.notEqual(other,leaf)
    assert.equal(leaf.map,other.map)
    assert.equal(leaf.normalMap,other.normalMap)
    leaf.onBeforeCompile(shader)
    assert.equal(shader.uniforms.leafWater.value,0)
    assert.equal(shader.uniforms.leafDetail.value,0)
    assert.equal(shader.uniforms.veinWeight.value,0)
    assert.equal(shader.uniforms.veinAtlas.value,null)
    assert.match(shader.fragmentShader,/texture2D\(veinAtlas,vNormalMapUv\)/)
    assert.match(shader.vertexShader,/bladePhase=fract/)
    assert.match(shader.fragmentShader,/hemisphereLights\[0\].skyColor\*beadSky/)
    assert.match(shader.fragmentShader,/transmitted = underside .* directLight.color/)
    assert.doesNotMatch(shader.fragmentShader,/outgoingLight\s*\+=/)
  }finally{T.TextureLoader.prototype.load=load}
})
