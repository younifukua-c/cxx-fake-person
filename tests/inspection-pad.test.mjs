import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {defaultParts,zero} from '../portrait-studio/schema.js'

const alias=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {handControls}=await import('../portrait-studio/hands.js')
const {palmTarget,palmScan}=await import('../src/render/inspection-pad.js')
alias.deregister()

// A small section of a middle finger, in neutral wrist units. Use the
// production hand binding, without requiring a local studio scan cache.
function patch(sign,sixth=false){
  const root=new T.Group(),hand=new T.Group(),sleeve=new T.Group()
  root.position.set(40,70,5)
  root.scale.set(1.1,.89,-1)
  root.rotation.x=.36
  root.add(hand)
  const fingers=Array.from({length:5},()=>new T.Group())
  fingers[4].visible=false
  const mesh={xyz:[],index:[],uv:[],weights:[]}
  for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    const i=mesh.xyz.length/3
    if(sixth)mesh.xyz.push(-16,-73.5+y,-41+z)
    else mesh.xyz.push(-13,-104.5+y,6.4+z)
    mesh.weights.push(0,0,1,0,0)
    mesh.uv.push((z+1)/2,(y+1)/2)
    if(y<1&&z<1)mesh.index.push(i,i+1,i+3,i+1,i+4,i+3)
  }
  // Include the wrist in the bounding sphere, as in the complete hand.
  mesh.xyz.push(0,16,0)
  mesh.weights.push(0,0,0,0,0)
  mesh.uv.push(0,0)
  if(sixth)mesh.base=mesh.xyz.length/3
  const controls=handControls({hand,sign,fingers},{mesh,map:null,normalMap:null,roughnessMap:null})
  controls.set(zero,defaultParts)
  controls.pose()
  const skin=hand.children.find(c=>c.isMesh)
  hand.add(sleeve)
  sleeve.add(skin)
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,
    fragmentShader:T.ShaderLib.standard.fragmentShader}
  skin.material.onBeforeCompile(shader)
  return {hand,skin,controls,sleeve,shader}
}

for(const sign of [-1,1])test('指腹跟随腕部、张指和握衣形变 '+sign,()=>{
  const {hand,skin,controls,shader}=patch(sign)
  const {position,tendon,padRest}=skin.geometry.attributes
  const before=palmTarget(hand)
  assert.equal(palmScan(hand),skin)
  assert.equal(before.mesh,skin)
  assert.equal(padRest.getW(before.index),3)
  assert.ok(Math.hypot(padRest.getX(before.index),padRest.getY(before.index))<.5)
  assert.equal(shader.uniforms.flex,skin.userData.palmFlex)
  const print=[...shader.uniforms.palmId.value]
  for(const [flex,grip] of [[.72,0],[-.23,.4],[-.1,1]]){
    hand.rotation.y+=.12
    hand.userData.fabricGrip=grip
    controls.pose()
    skin.userData.palmFlex.value=flex
    const {index,point,normal}=palmTarget(hand)
    assert.equal(index,before.index)
    assert.notEqual(point,before.point)
    const expected=new T.Vector3().fromBufferAttribute(position,index)
    const t=T.MathUtils.smoothstep(-expected.y,56,106)*grip
    expected.x+=((1-t)*flex-1.42*t)*tendon.getX(index)
    expected.y+=18*t
    assert.ok(expected.applyMatrix4(skin.matrixWorld).distanceTo(point)<.06)
    const side=new T.Vector3(-sign,0,0).transformDirection(skin.matrixWorld)
    assert.ok(Math.abs(normal.length()-1)<1e-6&&normal.dot(side)>.6)
    const ray=new T.Raycaster(point.clone().addScaledVector(normal,10),normal.clone().negate())
    const hit=ray.intersectObject(skin)[0]
    assert.ok(hit&&hit.point.distanceTo(point)<1e-5)
    assert.deepEqual(shader.uniforms.palmId.value,print)
  }
})

test('手套、缺失指头或隐藏手模都没有指纹目标',()=>{
  const {hand,skin,sleeve}=patch(1)
  for(const id of [0,1,2,4,5,6,7,2.5])assert.equal(palmTarget(hand,id),undefined)
  for(const node of [hand.parent,hand,sleeve,skin,skin.material]){
    node.visible=false
    assert.equal(palmScan(hand),undefined)
    assert.equal(palmTarget(hand),undefined)
    node.visible=true
  }
  assert.ok(palmTarget(hand))
  sleeve.remove(skin)
  assert.equal(palmTarget(hand),undefined)
})

test('额外手指有单独的指纹，不能冒充小指或缺失的中指',()=>{
  const {hand,skin}=patch(1,true)
  assert.equal(palmScan(hand),undefined)
  assert.equal(palmTarget(hand,5),undefined)
  const {index}=palmTarget(hand,6)
  assert.equal(skin.geometry.attributes.padRest.getW(index),6)
})
