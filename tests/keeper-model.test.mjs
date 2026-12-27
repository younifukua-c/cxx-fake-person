import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'

registerHooks({resolve(id,ctx,next){
  if(id.startsWith('/studio/'))id=new URL('../portrait-studio/'+id.slice(8),import.meta.url).href
  if(id.startsWith('/src/'))id=new URL('..'+id,import.meta.url).href
  return next(id==='/three/three.module.js'?'three':id,ctx)
}})

// Decode only the geometry here. Retain real wardrobe cuts, registered
// landmarks, hair and motions. WRIST_MESH enables the local hand scan.
const wrist=process.env.WRIST_MESH
globalThis.fetch=async path=>{
  const file=path==='/cache/wrist.json'?wrist:new URL('../public'+path,import.meta.url)
  return {ok:!!file,json:()=>JSON.parse(readFileSync(file,'utf8'))}
}
globalThis.Image=class{async decode(){this.onload?.()}}
globalThis.Path2D=class{rect(){} addPath(){}}
globalThis.document={createElement:()=>({getContext:()=>({
  drawImage(){},putImageData(){},getImageData:()=>({data:new Uint8ClampedArray(1254*1254*4)}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
})})}
T.TextureLoader.prototype.load=()=>new T.Texture()
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture()
const {residentModel}=await import('../src/render/resident-model.js')
const {buildFigure}=await import('../src/render/keeper-model.js')
const {dailyPortraits}=await import('../src/render/miniature-portrait.js')
const {wardrobe}=await import('../src/render/miniature-fabric.js')
const {faceData}=await import('../src/render/miniature-head.js')
const {inspectionGesture}=await import('../src/render/inspection-gesture.js')
const {inspectionHandoff}=await import('../src/render/inspection-handoff.js')
const {mountPhone}=await import('../src/render/phone-motion.js')
const {palmScan}=await import('../src/render/inspection-pad.js')
const {inspectionPresentation}=await import('../src/render/inspection-presentation.js')

async function compareBody(actor){
  const [atlas,outfits,makeHead]=await Promise.all([faceData(),wardrobe(['zhou'],true,true),dailyPortraits()])
  const {rig,hands,shoes}=buildFigure(new T.Group(),'zhou',atlas,outfits.zhou,makeHead)
  assert.notEqual(rig,actor.rig)
  assert.equal(shoes.length,2)
  assert.equal(hands.length,2)
  const headMeshes=head=>{
    const meshes=[]
    head.traverseVisible(node=>{if(node.isMesh)meshes.push(node)})
    return meshes
  }
  const daily=headMeshes(rig.head),close=headMeshes(actor.neck)
  assert.ok(daily.length>=3)
  assert.equal(daily.length,close.length)
  for(const [i,node] of daily.entries())
    assert.deepEqual(node.geometry.attributes.position.array,close[i].geometry.attributes.position.array)
  const shirt=rig.spine.getObjectByName('body')
  assert.deepEqual(shirt.geometry.attributes.uv.array,actor.shirt.geometry.attributes.uv.array)
  for(const [i,limb] of rig.limbs.entries())
    assert.deepEqual(limb.hand.position,actor.limbs[i].hand.position)
  assert.deepEqual(shirt.geometry.attributes.position.array,actor.shirt.geometry.attributes.position.array)
}

function checkNeck(actor){
  const {neck,shirt,root}=actor
  const throat=root.getObjectByName('keeper-neck'),collar=root.getObjectByName('keeper-collar')
  assert.ok(throat&&collar)
  assert.notEqual(shirt.material,collar.material)
  assert.equal(shirt.material.map,collar.material.map)
  const {position}=shirt.geometry.attributes
  let bridge=0,dip=0
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i)
    if(z>20&&x<33&&y>395){
      assert.ok(y>412&&z<43)
      bridge++
    }
    if(z>0&&x<1&&y>385&&y<393){
      assert.ok(z>=35&&z<=37.1)
      dip++
    }
  }
  assert.ok(bridge>=9)
  assert.equal(dip,1)
  const compile=mesh=>{
    const {vertexShader,fragmentShader}=T.ShaderLib.standard
    const shader={uniforms:{},vertexShader,fragmentShader}
    mesh.material.onBeforeCompile(shader)
    return shader
  }
  const body=compile(shirt),skin=compile(throat)
  assert.match(body.fragmentShader,/rainCloth/)
  assert.match(body.fragmentShader,/throatPigment/)
  assert.doesNotMatch(compile(collar).fragmentShader,/keeperChin/)
  assert.match(skin.fragmentShader,/neckLight/)
  const rest=neck.rotation.clone()
  for(const yaw of [-.6,0,.6]){
    neck.rotation.set(0,yaw,0)
    shirt.onBeforeRender()
    throat.onBeforeRender()
    const chin=body.uniforms.keeperChin.value
    assert.deepEqual(chin,skin.uniforms.keeperChin.value)
    assert.equal(Math.sign(chin.x),Math.sign(yaw))
  }
  neck.rotation.copy(rest)
}

function checkPalm(actor,p){
  const study=inspectionPresentation(actor,{
    frame:()=>({region:'rightHand',yaw:0}),
    seek:(region,anchor)=>anchor(new T.Vector3())?.toArray().every(Number.isFinite)
  })
  study.step(p,.4)
  assert.equal(study.focus('showPalm',true),!!wrist)
  if(!wrist)return
  const {hand}=actor.limbs[0]
  const mesh=palmScan(hand)
  const {position,palmRest}=mesh.geometry.attributes
  const edge=palmRest.array.findIndex((value,i)=>i%4===1&&value<=-35)
  assert.ok(edge>=0)
  const seam=()=>new T.Vector3().fromBufferAttribute(position,Math.floor(edge/4)).applyQuaternion(hand.quaternion)
  const rest=seam()
  study.step(p,.5,null,true)
  study.pose()
  const flex=mesh.userData.palmFlex.value
  actor.finishWrist()
  assert.ok(rest.distanceTo(seam())<.001)
  assert.equal(mesh.userData.palmFlex.value,flex)
  assert.equal(study.focus('print',true),true)
}

test('主角观察沿用本人面容、紫衫和完整日常动作，不借访客衣包',async t=>{
  const world=newHousehold(0,true)
  const p=world.people.zhou.person
  const warnings=[]
  t.mock.method(console,'warn',(...args)=>warnings.push(args[0]))
  const actor=await residentModel('zhou',true,true)
  assert.deepEqual(warnings,wrist?[]:['主角手模未就绪，保留原手部动作'])
  const {rig,face,shirt,limbs,neck}=actor
  assert.equal(rig.model,'zhou')
  assert.equal(actor.origin,'daily-face-zhou')
  assert.equal(actor.gazePitch,0)
  assert.equal(face,neck.getObjectByName(actor.origin))
  assert.equal(face.morphTargetInfluences.length,3)
  assert.equal(actor.skin,face.material)
  assert.equal(shirt.material.map.userData.source.src,'/art/keeper-clothes.webp')
  assert.ok(shirt.material.userData.dailyTailoring)
  assert.equal(inspectionHandoff(actor).hasPack(),false)
  await compareBody(actor)
  checkNeck(actor)
  const idle=actor.motion.usesGait(p)
  assert.equal(idle,false)
  actor.pose(p,0)
  actor.complexion(0,1,p)
  actor.finishHands(p)
  assert.ok(!rig.rifle.visible&&!rig.bowl.visible&&!rig.handset.visible)
  for(const limb of limbs){
    assert.equal(limb.hand.userData.part,'hand')
    assert.equal(limb.boot.userData.part,'shoe')
    assert.equal(!!palmScan(limb.hand),!!wrist)
    if(!wrist)assert.equal(limb.fingers.filter(f=>f.visible).length,4)
  }
  world.tick(.1)
  const before=structuredClone(p.gait)
  actor.pose(p,.1)
  assert.equal(actor.motion(p,.1,{}),true)
  actor.finishHands(p)
  assert.deepEqual(p.gait,before)
  const gesture=inspectionGesture(actor,'left',(hand,sign)=>{
    const device=new T.Group()
    hand.add(device)
    return mountPhone(device,sign)
  })
  const restingDepth=neck.position.z
  for(const amount of [1,1,1,0]){
    actor.pose(p,.2)
    gesture({phase:amount?'read':'rest',pose:amount,press:0},.2)
    actor.finishHands(p)
    const phone=limbs[1].hand.children.find(o=>o.userData.part==='phone')
    assert.equal(phone.visible,!!amount)
    assert.equal(!!palmScan(limbs[1].hand),!!wrist)
    actor.root.updateMatrixWorld(true)
    actor.root.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name))
  }
  assert.equal(neck.position.z,restingDepth)
  actor.pose(p,.4)
  if(wrist)for(const limb of limbs)assert.ok(limb.fingers.every(f=>!f.visible))
  actor.finishHands(p)
  checkPalm(actor,p)
})
