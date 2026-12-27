import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import test from 'node:test'
import * as T from 'three'
import {ageOnDay,daysPerYear} from '../src/core/aging.js'
import {setSkinYears,skinWear} from '../src/render/skin-years.js'

const alias=registerHooks({resolve(id,ctx,next){
  if(id.startsWith('/studio/'))id=new URL('../portrait-studio/'+id.slice(8),import.meta.url).href
  if(id.startsWith('/src/'))id=new URL('..'+id,import.meta.url).href
  return next(id==='/three/three.module.js'?'three':id,ctx)
}})
const {inspectionComplexion}=await import('../src/render/inspection-complexion.js')
const {visitorSkin}=await import('../src/render/inspection-skin.js')
const {complexion}=await import('../portrait-studio/surface.js')
const {skinLighting}=await import('../src/render/daily-skin.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {headSculpt}=await import('../src/render/miniature-head.js')
const {detailHand}=await import('../src/render/inspection-hands.js')
const {form}=await import('../src/render/sculpt.js')
const {bindPlayerHands}=await import('../src/render/plan-player-hands.js')
alias.deregister()

function compile(mesh){
  const shader={...T.ShaderLib[mesh.material.isMeshPhongMaterial?'phong':'standard'],uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  assert.equal(shader.fragmentShader.match(/uniform float [^;]*\bskinWear\b/g)?.length,1)
  return shader
}

test('8 至 95 岁按天渐变，生日无跳档，中年后细纹逐年加深',()=>{
  let last=skinWear(8),slope=0
  for(let i=1;i<=87*daysPerYear;i++){
    const wear=skinWear(ageOnDay(8,i+1))
    const step=wear-last
    assert.ok(step>0&&step<.00006&&step>slope)
    slope=step
    last=wear
  }
  assert.equal(last,1)
  assert.equal(skinWear(),skinWear(20))
  assert.ok(skinWear(20)<.04&&skinWear(45)<.25&&skinWear(70)>.5)
})

test('日常与观察保留同一人原有脸型和肤质，仅更新额纹、眼角、口周及斑点强度',async t=>{
  const root=new T.Group()
  const face=new T.Mesh(new T.SphereGeometry(65),visitorSkin({
    color:new T.Texture(),normal:new T.Texture(),cavity:new T.Texture()}))
  face.add(new T.LineSegments())
  root.add(face)
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture({width:2048,height:2048}))
  await complexion(face,{material:new T.ShaderMaterial()})
  const rain=inspectionComplexion({root,head:root,face},'dad')
  const daily=new T.Mesh(new T.SphereGeometry(),new T.MeshStandardMaterial())
  daily.name='daily-face-zhou'
  daily.geometry.setAttribute('sideUV',new T.BufferAttribute(new Float32Array(4),4))
  daily.material.onBeforeCompile=shader=>skinLighting(shader,{value:0})
  setSkinYears(daily,20)
  setSkinYears(root,45)
  const study=compile(face),plan=compile(daily)
  assert.match(study.fragmentShader,/vec3 skinCoord=vHead/)
  assert.match(plan.fragmentShader,/vec3 skinCoord=local/)
  for(const shader of [study,plan]){
    assert.match(shader.fragmentShader,/folds=skinWear\*faceFolds/)
    assert.match(shader.fragmentShader,/freckles/)
    assert.doesNotMatch(shader.fragmentShader,/FACE_POINT|HAIR_MASK/)
  }
  const version=face.material.version
  const registered=face.geometry.attributes.rest
  const tone=study.uniforms.tone.value.clone()
  for(let year=45;year<=95;year++){
    setSkinYears(root,year)
    assert.equal(study.uniforms.skinWear.value,skinWear(year))
    assert.equal(face.material.version,version)
    assert.equal(plan.uniforms.skinWear.value,skinWear(20))
  }
  rain(.6)
  assert.equal(study.uniforms.rainFilm.value,.6)
  assert.deepEqual(study.uniforms.tone.value,tone)
  assert.equal(face.geometry.attributes.rest,registered)
  setSkinYears(daily,95)
  assert.equal(study.uniforms.skinWear.value,plan.uniforms.skinWear.value)
})

function person(id){
  const rig=actorRig(new T.Group(),id)
  const hands=rig.limbs.map(limb=>{
    const parts=sleeves(limb,id,{cut:(node,key,rows)=>form(node,0x884433,rows)})
    limb.thumb=parts.thumb
    limb.fingers[4].visible=false
    return parts
  })
  return {rig,hands}
}

test('远处父母和主角的双手材质各自独立，年龄变化不影响邻人或握姿',()=>{
  const family=['dad','mom','zhou'].map(person)
  const skin=family.map(({rig,hands},i)=>{
    setSkinYears(rig.root,i===2?20:45)
    const palm=compile(hands[0].palm)
    assert.match(palm.fragmentShader,/crease.*skinWear/)
    assert.equal(palm.uniforms.skinWear,compile(hands[1].thenar).uniforms.skinWear)
    return palm.uniforms.skinWear
  })
  setSkinYears(family[0].rig.root,69.8)
  assert.deepEqual(skin.map(u=>u.value),[69.8,45,20].map(skinWear))
})

test('皮肤扫描缺失时备用脸型与分节手也能逐日变化，保留眨眼和关节',()=>{
  const {rig}=person('zhou')
  const blink=headSculpt(rig.head,'zhou',[new Uint8Array(1254*1254*4)])
  detailHand(rig.limbs[0],'zhou')
  setSkinYears(rig.root,33)
  let head,pad
  rig.root.traverse(node=>{
    if(node.geometry?.attributes.landmark)head=node
    if(node.material?.userData.articulatedHand)pad=node
  })
  const face=compile(head),finger=compile(pad)
  assert.match(face.fragmentShader,/skinCoord=vec3\(feature.x/)
  assert.match(face.fragmentShader,/uniform mat3 normalMatrix;/)
  assert.doesNotMatch(face.fragmentShader,/roughnessFactor/)
  assert.match(finger.fragmentShader,/wear=weathering.*skinWear/)
  assert.equal(finger.uniforms.skinWear,face.uniforms.skinWear)
  blink(1)
  const lid=face.uniforms.blink.value
  setSkinYears(rig.root,53.5)
  assert.equal(face.uniforms.blink.value,lid)
  assert.equal(finger.uniforms.skinWear.value,skinWear(53.5))
})

test('主角晚到的扫描手继承当前年龄，抓握、指纹、腕部坐标与程序均保持',()=>{
  const {rig,hands}=person('zhou')
  setSkinYears(rig.root,20)
  // A small neutral patch is enough to exercise the real delayed mount.
  const mesh={xyz:[],uv:[],weights:[],index:[]}
  for(const y of [-106,-74,-54,-32,0,13,24,36]){
    const i=mesh.xyz.length/3
    for(const z of [-7,7]){
      mesh.xyz.push(9,y,z)
      mesh.uv.push(0,0)
      mesh.weights.push(0,0,1,0,0)
    }
    if(i)mesh.index.push(i-2,i-1,i,i-1,i+1,i)
  }
  const pose=bindPlayerHands(rig,hands,{mesh,map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()})
  setSkinYears(rig.root,49)
  pose({profile:{identity:{name:'周野',age:20}},effect:{}})
  for(const {hand} of rig.limbs){
    setSkinYears(rig.root,49)
    let palm
    hand.traverse(node=>{if(node.geometry?.attributes.padRest)palm=node})
    assert.ok(palm)
    const {fragmentShader,uniforms}=compile(palm)
    assert.match(fragmentShader,/pressure.*skinWear/)
    assert.match(fragmentShader,/weathered=backArea\*skinWear/)
    assert.equal(uniforms.skinWear.value,skinWear(49))
    const seed=uniforms.palmId.value.slice(),pose=uniforms.flex.value
    const rest=palm.geometry.attributes.palmRest,version=palm.material.version
    setSkinYears(rig.root,80)
    assert.equal(uniforms.skinWear.value,skinWear(80))
    assert.equal(palm.material.version,version)
    assert.equal(palm.geometry.attributes.palmRest,rest)
    assert.deepEqual(uniforms.palmId.value,seed)
    assert.equal(uniforms.flex.value,pose)
  }
})
