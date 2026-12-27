import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import * as T from 'three'
import {fruitAccess,fruitTrees,fruitStage,treeStand} from '../src/core/orchard.js'
import {newHousehold} from '../src/core/household.js'
import {actorScale,depth} from '../src/core/gait.js'
import {woodType} from '../src/core/timber.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {harvestLift}=await import('../src/render/harvest-motion.js')
const {orchard}=await import('../src/render/estate-orchard.js')
const {estateCraft}=await import('../src/render/estate-craft.js')
const {surface}=await import('../src/render/estate-surfaces.js')

// Keep asset requests and the shared skin canvas out of these geometry tests.
function mockTextures(t){
  const original=globalThis.document
  t.after(()=>{
    if(original)globalThis.document=original
    else delete globalThis.document
  })
  globalThis.document={createElement:()=>({getContext:()=>({
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}
  })})}
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
}

test('fruit, stem and stump respond to temporary grip, cancellation, harvest and regrowth',t=>{
  mockTextures(t)
  const root=new T.Group(),a=estateCraft(root)
  a.surfaces.shrub=surface('shrub',{prop:true,leaves:true})
  const update=orchard(a,root)
  a.flush()
  const life={timber:{cuts:{},revision:0},orchard:{picked:{},revision:0}}
  for(const tree of fruitTrees){
    const trunk=root.getObjectByName(tree.label)
    const stump=root.getObjectByName(tree.label+' stump')
    const crop=root.getObjectByName(tree.id+' crop'),stems=root.getObjectByName(tree.id+' stems')
    const n=tree.fruit.length,id=tree.fruit[0].id
    update(life,1,id)
    assert.equal(crop.count,n-1)
    assert.equal(stems.count,n-1)
    update(life,1)
    assert.equal(crop.count,n)
    assert.equal(stems.count,n)
    life.orchard.picked[id]=1
    life.orchard.revision++
    update(life,1)
    assert.equal(crop.count,n-1)
    life.timber.cuts[tree.id]=1
    life.timber.revision++
    update(life,1)
    assert.ok(!trunk.visible&&stump.visible&&!crop.visible)
    update(life,40)
    assert.ok(trunk.visible&&!stump.visible&&!crop.visible&&trunk.scale.x<.85)
    update(life,1+woodType(tree)[1])
    assert.ok(trunk.visible&&!stump.visible&&crop.visible&&trunk.scale.x===1)
  }
})

test('ground and supported picks make actual contact with the fruit and release it on interruption',t=>{
  mockTextures(t)
  const world=newHousehold(0,true)
  world.tick(1/60)
  const p=world.player.person
  p.zone='yard'
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  const used=new Set()
  for(const tree of fruitTrees){
    for(const fruit of tree.fruit){
      const [x,y]=treeStand(tree,fruit)
      Object.assign(p,{x,y})
      const {reach,lift}=fruitAccess(p,fruit)
      assert.equal(lift>0,reach==='climb')
      if(reach==='unreachable'){
        assert.equal(lift,0)
        continue
      }
      used.add(reach)
      if(lift)assert.equal(lift,fruit.support.h-14)
      const pick={treeId:tree.id,fruitId:fruit.id,height:fruit.height,stage:fruitStage({},1,fruit),
        dx:tree.x+fruit.dx-x,dz:(tree.y-y)/depth+fruit.dz,lift}
      const heading=Math.atan2(pick.dz,pick.dx)
      Object.assign(p,{heading,target:heading,active:{treePick:pick,started:true,duration:1}})
      for(const phase of [0,.22,.41,.57,.63,.64]){
        p.phase=phase
        rig.update(p,1/60)
        assert.equal(!!rig.harvest,phase>=.64,fruit.id+' · '+reach)
        const limit=pick.lift?fruit.support.h-14:0
        assert.ok(harvestLift(p)>=0&&harvestLift(p)<=limit+1e-8)
      }
      const {mesh}=rig.harvest
      assert.equal(mesh.parent,rig.limbs[0].hand)
      const pos=mesh.getWorldPosition(new T.Vector3()).multiplyScalar(actorScale(p))
      pos.y+=harvestLift(p)
      assert.ok(pos.distanceTo(new T.Vector3(pick.dx,pick.height,pick.dz))<1e-6,fruit.id)
      if(pick.lift){
        const {x:fx,h,z:fz,yaw}=fruit.support
        for(const {boot} of rig.limbs){
          const foot=boot.localToWorld(new T.Vector3(0,-108,0)).multiplyScalar(actorScale(p))
          const dx=foot.x+x-tree.x-fx,dz=foot.z+(y-tree.y)/depth-fz
          const across=Math.cos(yaw)*dx-Math.sin(yaw)*dz
          const along=Math.sin(yaw)*dx+Math.cos(yaw)*dz
          assert.ok(Math.abs(across)<2&&Math.abs(along)<16,fruit.id+' · fork')
          // The boot fitting pass can compress the raw sole up to 12 rig units.
          assert.ok(Math.abs(foot.y+harvestLift(p)-h)<3.5,fruit.id+' · sole')
        }
      }
      for(const phase of [.83,.94,.97,1]){
        p.phase=phase
        rig.update(p,1/60)
        assert.equal(rig.harvest?.mesh,mesh,fruit.id+' · '+phase)
        assert.equal(mesh.parent,rig.limbs[0].hand)
      }
      assert.equal(harvestLift(p),0)
      const up=new T.Vector3(0,1,0).applyQuaternion(mesh.getWorldQuaternion(new T.Quaternion()))
      assert.ok(up.y>.99,fruit.id+' · stalk')
      p.active=null
      rig.update(p,1/60)
      assert.equal(mesh.parent,null)
      assert.equal(harvestLift(p),0)
    }
  }
  assert.deepEqual(used,new Set(['ready','climb']))
})

test('no fruit follows an empty hand and no unsupported ascent lifts the boots',t=>{
  mockTextures(t)
  const world=newHousehold(0,true)
  world.tick(1/60)
  const p=world.player.person
  p.zone='yard'
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  const all=fruitTrees.flatMap(tree=>tree.fruit)
  // Replay an invalid ground-only attempt at a real high fruit. An old
  // save with a lift but no fork must not carry an actor into the air.
  for(const [fruit,lift] of [[all.reduce((a,b)=>a.height>b.height?a:b),0],[all.find(f=>!f.support),70]]){
    const tree=fruitTrees.find(t=>t.id===fruit.treeId)
    const [x,y]=treeStand(tree,fruit)
    const dx=tree.x+fruit.dx-x,dz=(tree.y-y)/depth+fruit.dz
    const heading=Math.atan2(dz,dx)
    const treePick={treeId:tree.id,fruitId:fruit.id,height:fruit.height,dx,dz,lift}
    Object.assign(p,{x,y,heading,target:heading,active:{treePick,started:true,duration:1}})
    for(const phase of [.4,.6,.64,.7,.82,.94]){
      p.phase=phase
      rig.update(p,1/60)
      assert.equal(harvestLift(p),0)
      assert.ok(!rig.harvest)
    }
  }
})
