import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {actorScale} from '../src/core/gait.js'
import {tryJump,advanceJump} from '../src/core/player-jump.js'
import {jumpCompression} from '../src/render/stride-pose.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {miniatureLeg,sleeves,dress}=await import('../src/render/miniature-costume.js')
const {form,oval,batchParts}=await import('../src/render/sculpt.js')
const {bindEyeBody,mountEyeBody,reflectEyeBody}=await import('../src/render/eye-body.js')
const {eyeCamera}=await import('../src/render/eye-camera.js')
const {soleHeight}=await import('../src/render/footwear.js')
hook.deregister()

function jumper(){
  const game=newHousehold(34,true),p=game.player.person
  moveZone(game.player,'hall',[965,649],Math.PI/2)
  game.tick(1/60)
  const id=p.profile.appearance.model,node=new T.Group(),scene=new T.Scene()
  const eyes=eyeCamera(),{camera}=eyes
  eyes.connect(p)
  eyes.pan(0,630)
  let time=0
  const rig=actorRig(node,id),cloth=new T.MeshStandardMaterial({side:T.DoubleSide})
  const clothes={bootColor:0x472617,cut:(parent,key,rows,s,fold)=>form(parent,cloth,rows,fold)}
  const hair=oval(rig.head,0x241821,0,73,7,91,109,105)
  rig.drape=dress(rig.spine,rig.pelvis,id,clothes)
  const shoes=rig.limbs.map(l=>miniatureLeg(l,clothes))
  for(const limb of rig.limbs)limb.thumb=sleeves(limb,id,clothes).thumb
  batchParts(rig.root)
  bindEyeBody(node,rig)
  const soles=rig.limbs.map(l=>l.boot.getObjectByName('outsole'))
  function pose(jump){
    node.removeFromParent()
    node.scale.setScalar(1)
    p.jump=jump
    rig.update(p,1/60)
    rig.pelvis.updateMatrix()
    shoes.forEach((plant,i)=>plant(p.gait.legs[i].lift+rig.root.position.y))
    node.scale.setScalar(actorScale(p))
    scene.add(node)
    eyes.track(time+=1/60)
    node.position.set(camera.position.x,0,camera.position.z)
    mountEyeBody(camera,node,p,{})
    scene.updateMatrixWorld(true)
    return soles.map(o=>soleHeight(o.geometry.attributes.position,o.matrixWorld))
  }
  return {p,rig,node,camera,hair,pose}
}

test('空格起跳屈膝时实鞋离地，双脚着地后髋部缓冲，结束恢复原站姿',()=>{
  const {p,rig,pose}=jumper()
  const base=pose(null)
  const hip=rig.pelvis.position.clone(),rest=rig.limbs.map(l=>l.shin.rotation.x)
  const legs=structuredClone(p.gait.legs)
  for(let i=0;i<=30;i++){
    const phase=i/30,height=4*45*phase*(1-phase)
    const soles=pose({height,phase,landing:0})
    assert.ok(Math.abs(rig.root.position.y*actorScale(p)-height)<1e-6)
    for(const h of soles)assert.ok(h>=height-1,'鞋底进入地面 '+phase+' '+h)
    if(i===15){
      for(const [n,l] of rig.limbs.entries())assert.ok(l.shin.rotation.x>rest[n]+.35)
      assert.ok(Math.min(...soles)>height+6)
    }
  }
  for(let i=0;i<=10;i++){
    const landing=i/10
    const soles=pose({height:0,phase:1,landing})
    for(const h of soles)assert.ok(Math.abs(h)<.25,'着地未踩稳 '+h)
    if(i===4)assert.ok((hip.y-rig.pelvis.position.y)*actorScale(p)>9)
  }
  assert.deepEqual(pose(null),base)
  assert.ok(rig.pelvis.position.equals(hip))
  assert.deepEqual(p.gait.legs,legs)
})

test('实际起跳到落地全程眼位与骨架同帧，落地只触发一次脚步声',()=>{
  const {p,rig,camera,pose}=jumper()
  pose(null)
  const base=camera.position.y
  assert.ok(tryJump(p))
  let sound=0,frames=0
  while(p.jump&&frames++<90){
    advanceJump(p,1/60,()=>sound++)
    const soles=pose(p.jump)
    const lift=p.jump?.height??0
    const compression=jumpCompression(p.jump)
    assert.ok(Math.abs(camera.position.y-base-lift+11*compression)<.01)
    assert.ok(Math.abs(rig.root.position.y*actorScale(p)-lift)<.01)
    if(lift>0)assert.ok(Math.min(...soles)>0)
    else assert.ok(Math.max(...soles.map(Math.abs))<.25)
  }
  assert.ok(!p.jump&&frames>30)
  assert.equal(sound,1)
  assert.ok(Math.abs(camera.position.y-base)<.01)
})

test('镜子沿用低头同一副腾空骨架，持物手腕姿势不被摆臂抢占',()=>{
  const {p,rig,node,camera,hair,pose}=jumper()
  p.houseCarry='bottle'
  pose(null)
  const hands=rig.limbs.map(({hand})=>hand.getWorldPosition(new T.Vector3()))
  pose({height:46,phase:.5,landing:0})
  assert.equal(hair.material.colorWrite,false)
  const knees=rig.limbs.map(l=>l.shin.getWorldPosition(new T.Vector3()))
  reflectEyeBody(camera,()=>{
    assert.equal(hair.material.colorWrite,true)
    for(const [i,l] of rig.limbs.entries()){
      assert.ok(knees[i].equals(l.shin.getWorldPosition(new T.Vector3())))
      const wrist=l.hand.getWorldPosition(new T.Vector3())
      assert.ok(Math.abs(wrist.y-hands[i].y-46)<4)
    }
  })
  assert.equal(hair.material.colorWrite,false)
  node.removeFromParent()
  assert.equal(hair.material.colorWrite,true)
  assert.equal(rig.root.position.y,0)
})
