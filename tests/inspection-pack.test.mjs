import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {household} from '../src/core/household.js'
import {castPoses} from '../src/render/cast-poses.js'
import {previewHandoff} from '../src/render/inspection-preview.js'
import {handlePoint,handleRadius,holdingPoint,palmGrip} from '../src/render/inspection-transfer.js'
import {actorScale,depth} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {inspectionHandoff}=await import('../src/render/inspection-handoff.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {joint,form,batchParts}=await import('../src/render/sculpt.js')
const {dress}=await import('../src/render/miniature-costume.js')
const {fieldPack,satchel}=await import('../src/render/inspection-pack.js')
const {detailHand}=await import('../src/render/inspection-hands.js')
const {gripLoop}=await import('../src/render/inspection-motion-hands.js')

function addFingers(rig){
  for(const limb of rig.limbs){
    limb.fingers=Array.from({length:4},(_,i)=>joint(limb.hand,0,-42,21-i*14))
    limb.thumb=joint(limb.hand)
  }
}

function loop(pack,amber,side){
  const item=amber?pack.children[0]:pack
  return item.localToWorld(handlePoint(new T.Vector3(),amber,side))
}
function pad(rig,side){
  const hand=rig.limbs.find(l=>l.sign===side).hand
  return holdingPoint(hand,side,new T.Vector3())
}

test('both hands follow the chosen skin tone and curling a finger leaves the palm in place',()=>{
  const rig=actorRig(new T.Group(),'gu'),tone=0x976544
  addFingers(rig)
  for(const limb of rig.limbs){
    detailHand(limb,'gu',undefined,tone)
    const palm=limb.hand.children.find(o=>o.isMesh)
    const finger=limb.fingers[0].children[0]
    assert.equal(palm.material.color.getHex(),tone)
    assert.equal(finger.material.color.getHex(),tone)
    assert.notEqual(palm.material,finger.material)
    const {position,color,normal}=palm.geometry.attributes
    assert.equal(color.count,position.count)
    assert.ok([color,position,normal].every(a=>a.array.every(Number.isFinite)))
    const rest=position.array.slice()
    limb.fingers[0].userData.curlHandle(1)
    assert.deepEqual(position.array,rest)
  }
})

test('the visible scan wraps the tilted handle all the way to the outer finger and resets',()=>{
  for(const sign of [-1,1])for(const amber of [true,false]){
    const hand=new T.Group(),centre=palmGrip(new T.Vector3(),sign)
    const skin=form(joint(hand),0xd69370,[[-94,6,31,0,-sign*7],[-62,7,34,0,sign*6]])
    const geo=skin.geometry,{position}=geo.attributes
    const weights=new Float32Array(position.count).fill(.5)
    geo.setAttribute('tendon',new T.BufferAttribute(weights.slice(),1))
    geo.setAttribute('thumb',new T.BufferAttribute(new Float32Array(position.count),1))
    const start=position.array.slice(),axis=new T.Vector3(.28*sign,.21,1).normalize()
    const r=handleRadius(amber)
    const reset=gripLoop({hand,sign},centre,axis,1,r)
    const point=new T.Vector3()
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).sub(centre)
      assert.ok(point.addScaledVector(axis,-point.dot(axis)).length()>=r)
    }
    assert.ok(geo.attributes.tendon.array.every(v=>v===0))
    reset()
    assert.deepEqual(position.array,start)
    assert.deepEqual(geo.attributes.tendon.array,weights)
  }
})

// Check the rigid cargo during the forward sweep, after it has cleared
// the fitted back. The animated shoulder loops are meant to touch clothing.
function separation(cargo){
  let closest=Infinity
  const point=new T.Vector3()
  cargo.traverse(o=>{
    if(!o.isMesh)return
    const positions=o.geometry.attributes.position
    for(let i=0;i<positions.count;i+=4){
      point.fromBufferAttribute(positions,i).applyMatrix4(o.matrixWorld)
      if(point.y>250)closest=Math.min(closest,Math.hypot(point.x/140,point.z/106))
    }
  })
  return closest
}

test('both pack variants clear the hip on either side and return to the original rig',()=>{
  const camera=new T.PerspectiveCamera()
  camera.position.set(0,1066,1390)
  const viewer=household(0).player.person
  for(const amber of [true,false]){
    const rig=actorRig(new T.Group(),'gu')
    const {spine,pelvis,root,limbs,head}=rig
    addFingers(rig)
    for(const limb of limbs)detailHand(limb,'gu')
    const outer=joint(spine)
    outer.userData.part='coat'
    dress(outer,pelvis,'gu',{amber,cut:(parent,id,rows)=>form(parent,0x311220,rows)})
    const pack=outer.children.find(o=>o.userData.part==='pack')
    if(amber)fieldPack(pack)
    else satchel(pack,null)
    const action=inspectionHandoff({rig,neck:head})
    const original=pack.position.clone()
    for(const side of [-1,1]){
      const finger=limbs.find(l=>l.sign===side).fingers[0]
      const tip=finger.children[0].geometry.attributes.position
      const rest=tip.array.slice()
      for(let i=0;i<=30;i++){
        action.reset()
        for(const limb of limbs)for(const node of [limb.arm,limb.hand,limb.elbow])node.rotation.set(0,0,0)
        action.pose({viewer,side,part:'pack',progress:i/30},camera)
        root.updateMatrixWorld(true)
        const moving=spine.children.find(c=>c.userData.part==='pack')
        const cargo=moving.children.find(c=>c.userData.part==='pack')
        assert.equal(pack.visible,false)
        assert.equal(moving.visible,i<30)
        assert.ok(cargo.matrixWorld.elements.every(Number.isFinite))
        if(i===25){
          const keeper=spine.children.find(o=>o.visible&&o.userData.part==='receivingHand')
          const second=holdingPoint(keeper,-side,new T.Vector3())
          assert.ok(pad(rig,side).distanceTo(loop(cargo,amber,side))<.01)
          assert.ok(second.distanceTo(loop(cargo,amber,-side))<.01)
          assert.ok(tip.getY(0)>rest[1]+15,JSON.stringify({amber,side,tip:tip.getY(0),base:rest[1]}))
          action.reset()
          assert.deepEqual(tip.array,rest)
        }
        if(i>=7&&i<27)assert.ok(separation(cargo)>1,'crossed the torso at '+i)
      }
      action.reset()
      assert.equal(pack.visible,true)
      assert.deepEqual(pack.position,original)
      assert.equal(outer.visible,true)
    }
  }
})

test('the inset keeper takes the actual handle, holds it throughout the search and gives it back',()=>{
  const owner={id:'gu',x:1413,y:773,height:229,heading:Math.PI/2,elapsed:0}
  const viewer={id:'zhou',x:1413,y:822,height:225,heading:-.557,elapsed:0}
  const world=(p,v)=>v.multiplyScalar(actorScale(p)).add(new T.Vector3(p.x,0,feet(p)/depth))
  function actor(person){
    const rig=actorRig(new T.Group(),person.id)
    rig.root.rotation.y=Math.PI/2-person.heading
    addFingers(rig)
    return {rig,node:rig.root,update(){}}
  }
  for(const amber of [true,false]){
    const a=actor(owner),b=actor(viewer)
    const pose=castPoses(p=>p===owner?a:b,()=>{})
    const {spine,pelvis}=a.rig
    dress(spine,pelvis,'gu',{amber,cut:(parent,id,rows)=>form(parent,0x311220,rows)})
    batchParts(a.node)
    const pack=spine.children.find(node=>node.userData.part==='pack')
    const nodes=[spine,b.rig.spine,pack,...pack.children,...[a,b].flatMap(o=>o.rig.limbs.flatMap(l=>[l.arm,l.elbow,l.hand,l.thumb,...l.fingers]))]
    const snapshot=()=>nodes.map(o=>[o.visible,...o.position,...o.rotation,o.geometry?.uuid])
    const home=snapshot()
    for(const side of [1,-1])for(const people of [[viewer,owner],[owner,viewer]]){
      for(const progress of [.65,.81,.835,.91,1,1,.91,.835,.65,.12]){
        previewHandoff(owner,{viewer,side,part:'pack',progress},()=>{
          pose(people)
          a.node.updateMatrixWorld(true)
          b.node.updateMatrixWorld(true)
          assert.ok(pack.visible)
          if(progress>=.65&&progress<=.835){
            const miss=pad(a.rig,side).distanceTo(loop(pack,amber,side))
            assert.ok(miss<.01,JSON.stringify({amber,side,progress,miss}))
          }
          if(progress>=.81){
            const handle=world(owner,loop(pack,amber,-side))
            const miss=world(viewer,pad(b.rig,-side)).distanceTo(handle)
            assert.ok(miss<.01,JSON.stringify({amber,side,progress,miss}))
          }
        })
        assert.deepEqual(snapshot(),home)
      }
    }
    // Regular orthographic estate, including a side-on keeper at the
    // last reachable position. The preceding cases use the legacy porch.
    const standing={...viewer}
    owner.zone=viewer.zone='hall'
    owner.profile={appearance:{model:'gu'}}
    viewer.profile={appearance:{model:'zhou'}}
    for(const yaw of [0,1,Math.PI/2,2.5,Math.PI])for(const distance of [65,80,95,110,125,140,150,159]){
      viewer.y=owner.y+distance*depth
      b.node.rotation.y=Math.PI-yaw
      for(const side of [-1,1]){
        previewHandoff(owner,{viewer,side,part:'pack',progress:.821},()=>{
          pose([owner,viewer])
          a.node.updateMatrixWorld(true)
          b.node.updateMatrixWorld(true)
          const miss=world(owner,loop(pack,amber,-side)).distanceTo(world(viewer,pad(b.rig,-side)))
          assert.ok(miss<.01,JSON.stringify({amber,yaw,distance,side,miss}))
          assert.ok(pad(a.rig,side).distanceTo(loop(pack,amber,side))<.01)
        })
        assert.deepEqual(snapshot(),home)
      }
    }
    Object.assign(viewer,standing)
    delete viewer.zone
    delete owner.zone
  }
})

test('inset handoffs follow the same pack in both directions and leave daily cached poses intact',()=>{
  const subject={elapsed:0},bystander={elapsed:0}
  for(const amber of [true,false]){
    const rig=actorRig(new T.Group(),'gu')
    const {spine,pelvis,root,limbs}=rig
    dress(spine,pelvis,'gu',{amber,cut:(parent,id,rows)=>form(parent,0x311220,rows)})
    batchParts(root)
    const pack=spine.children.find(node=>node.userData.part==='pack')
    const actor={rig,node:root,update(){}}
    const pose=castPoses(()=>actor,()=>{})
    const nodes=[pack,...pack.children,...limbs.flatMap(l=>[l.arm,l.elbow,l.hand])]
    const snapshot=()=>nodes.map(node=>[node.visible,...node.position,...node.scale,...node.rotation])
    const home=snapshot()
    const draw=()=>{pose([subject]);root.updateMatrixWorld(true)}
    for(const side of [-1,1]){
      const exchange={side,part:'pack',progress:0}
      const poses=[]
      for(let i=0;i<=60;i++){
        const k=Math.min(i,60-i)
        exchange.progress=k/30
        previewHandoff(subject,exchange,()=>{
          draw()
          assert.equal(pack.visible,k!==30)
          const state=snapshot()
          if(!i)assert.deepEqual(state,home)
          if(i<=30)poses.push(state)
          else assert.deepEqual(state,poses[k])
          if(k>6&&k<27)assert.ok(separation(pack.children[0])>1,'inset cargo crossed torso at '+i)
          if(k===15)assert.ok(side*pack.position.x>160)
        })
        assert.deepEqual(snapshot(),home)
      }
    }
    const coat={side:1,part:'coat',remove:true,progress:1}
    previewHandoff(bystander,coat,()=>{draw();assert.deepEqual(snapshot(),home)})
    assert.throws(()=>previewHandoff(subject,coat,()=>{
      draw()
      assert.equal(pack.visible,false)
      throw Error('abort')
    }),/abort/)
    draw()
    assert.deepEqual(snapshot(),home)
    pack.visible=false
    previewHandoff(subject,coat,draw)
    assert.equal(pack.visible,false)
  }
})
