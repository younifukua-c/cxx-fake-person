import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')
const {tailoredPanel,registerWeave}=await import('../src/render/garment-surface.js')
const {wearRain}=await import('../src/render/wet-clothing.js')
const {bindEyeBody,mountEyeBody,reflectEyeBody}=await import('../src/render/eye-body.js')
hook.deregister()

function wearer(id='zhou'){
  const scene=new T.Scene(),node=new T.Group(),camera=new T.PerspectiveCamera()
  scene.add(node)
  camera.position.set(0,210,0)
  const rig=actorRig(node,id),cloth=tailoredPanel(new T.Texture(),new T.Texture(),true)
  const cuts={cut(parent,key,rows,s,fold){
    const mesh=form(parent,cloth,rows,fold)
    const g=mesh.geometry
    g.setAttribute('tailoring',g.attributes.position.clone())
    registerWeave(g,true,key)
    return mesh
  }}
  const hands=rig.limbs.map(l=>{
    const part=sleeves(l,id,cuts)
    l.thumb=part.thumb
    return part
  })
  bindEyeBody(node,rig)
  const p={id,height:225,zone:'hall',rainExposure:.65}
  wearRain(node,p,0)
  return {camera,rig,node,hands,show:()=>mountEyeBody(camera,node,p,{})}
}

test('玩家卷袖腕口沿用手掌肤色，保留原袖口与受雨，并在镜中和退场后还原',()=>{
  const {camera,hands,node,show}=wearer()
  const {top,lower,palm}=hands[0],original=palm.geometry,cloth=lower.material
  show()
  const {vertexShader,fragmentShader}=T.ShaderLib.standard
  const shader={uniforms:{},vertexShader,fragmentShader}
  lower.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.rainCloth.value.z,.65)
  assert.ok(shader.uniforms.eyeTone.value.equals(palm.material.color))
  assert.match(shader.vertexShader,/eyeSkin=position/)
  assert.match(shader.fragmentShader,/mix\(eyeTone,diffuseColor/)
  assert.equal(lower.material.map,cloth.map)
  assert.equal(top.material,cloth)
  assert.notEqual(lower.material,cloth)
  assert.notEqual(palm.geometry,original)
  reflectEyeBody(camera,()=>{
    assert.equal(lower.material,cloth)
    assert.equal(palm.geometry,original)
  })
  assert.notEqual(palm.geometry,original)
  node.removeFromParent()
  assert.equal(lower.material,cloth)
  assert.equal(palm.geometry,original)
})

test('左右握持与闭拳的全部控制点原位，手指接触形变后仍能复用近景网格',()=>{
  const {node,hands,rig,show}=wearer()
  for(const l of rig.limbs){
    l.relaxHand(.7)
    l.fingers[4].visible=false
  }
  const originals=hands.flatMap(h=>h.digits.map(({pad})=>({pad,source:pad.geometry,curl:pad.morphTargetInfluences[0]})))
  show()
  for(const l of rig.limbs)assert.equal(l.fingers[4].visible,false)
  for(const {pad,source,curl} of originals){
    const dense=pad.geometry
    assert.equal(dense.attributes.position.count,13*20)
    assert.equal(pad.morphTargetInfluences[0],curl)
    for(const [a,b] of [[source.attributes.position,dense.attributes.position],
      [source.morphAttributes.position[0],dense.morphAttributes.position[0]]]){
      for(let i=0;i<a.count;i++){
        const j=2*Math.floor(i/10)*20+2*(i%10)
        assert.ok(new T.Vector3().fromBufferAttribute(a,i).equals(new T.Vector3().fromBufferAttribute(b,j)))
      }
    }
  }
  const {pad,source}=originals[0],detail=pad.geometry
  node.removeFromParent()
  assert.equal(pad.geometry,source)
  source.attributes.position.setX(1,9)
  source.attributes.position.needsUpdate=true
  show()
  assert.equal(pad.geometry,detail)
  assert.equal(detail.attributes.position.getX(2),9)
})
