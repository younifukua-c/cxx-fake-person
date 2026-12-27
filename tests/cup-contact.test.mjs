import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {actorScale,depth} from '../src/core/gait.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {feet,stops} from '../src/core/room.js'
import {cupSource,sourceIds,shelfFoot,shelfStand} from '../src/core/cup-sources.js'
import {counterHeight} from '../src/core/kitchen-layout.js'
import {useWater,handleWater} from '../src/core/drinking.js'

function geometry(t){
  const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
  const hook=registerHooks({resolve:(id,c,next)=>next(aliases[id]??id,c)})
  const old=globalThis.document
  t.after(()=>{hook.deregister();if(old)globalThis.document=old;else delete globalThis.document})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},{get:(o,k)=>o[k]??(()=>ctx)})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
}

test('取水时仅所选龙头或壶嘴出水，三套洗手池与热水壶的三维位置和点击坐标一致',async t=>{
  geometry(t)
  const {estateCraft}=await import('../src/render/estate-craft.js')
  const {kitchenAndBath}=await import('../src/render/estate-kitchen.js')
  const scene=new T.Scene(),craft=estateCraft(scene),update=kitchenAndBath(craft)
  craft.flush()
  scene.updateMatrixWorld(true)
  const fixtures={basin:'Kitchen double sink',bathVanity:'Washstand',familyBasin:'Family washstand',kitchen:'Drinking kettle'}
  const streams=Object.entries(fixtures).map(([id,name])=>{
    const model=scene.getObjectByName(name)
    const stream=model.getObjectByName('Water stream')
    const source=cupSource(id),[x,y]=source.spout??source.point
    const pos=stream.getWorldPosition(new T.Vector3())
    assert.ok(Math.hypot(pos.x-x,pos.z-y/depth)<.01,id)
    return [id,stream]
  })
  for(const id of sourceIds){
    for(const progress of [.1,.6,.93]){
      update(false,null,[{zone:cupSource(id).zone,active:{cupSource:id},cupProgress:progress}])
      for(const [key,stream] of streams)assert.equal(stream.visible,id===key&&progress===.6,id+' → '+key)
    }
  }
})

test('九处接水实模，杯口到水流的水平距离不超过杯口半径，河水和井水来自浸入动作',async t=>{
  geometry(t)
  const {actorRig}=await import('../src/render/actor-rig.js')
  const {cupPose,drinkingHand}=await import('../src/render/cup-motion.js')
  const {radius,lip}=await import('../src/render/enamel-cup.js')
  for(const id of sourceIds){
    const w=newHousehold(0),p=w.player.person,s=estate(w)
    initLife(s,w)
    for(const q of w.all)q.absent=q!==p
    s.life.drinking.boiled=1
    s.life.caskLitres={[id]:1}
    const source=cupSource(id),[x,y]=source.spout??source.point
    moveZone(w.player,'hall',stops.mother,0)
    assert.equal(useWater(s,p,'take','cup1'),null)
    moveZone(w.player,source.zone,source.stand??source.at,-Math.PI/2)
    assert.equal(handleWater(s,w.player,'fill',id,()=>{}),null)
    const rig=actorRig(new T.Group(),p.profile.appearance.model)
    const hold=drinkingHand(rig,new T.Object3D())
    let samples=0,low=Infinity
    for(let i=0;i<90;i++){
      advanceLife(s,w,1/60)
      w.tick(1/60)
      rig.cupPose=cupPose(p,s.life.drinking.cups)
      rig.update(p,1/60)
      hold(rig.cupPose,1/60,p)
      if(p.cupProgress<.5||p.cupProgress>.73)continue
      const root=rig.cupHandle.parent
      const real=point=>root.localToWorld(point).multiplyScalar(actorScale(p))
      const rim=real(new T.Vector3(0,lip,0))
      low=Math.min(low,real(new T.Vector3(0,lip,radius)).y)
      if(source.kind!=='river'&&source.kind!=='well'){
        const distance=Math.hypot(rim.x+p.x-x,rim.z+(feet(p)-y)/depth)
        assert.ok(distance<radius*.208,id+' '+distance)
      }
      samples++
    }
    assert.ok(samples>=20)
    if(source.kind==='river'||source.kind==='well')assert.ok(low<source.height,id+' '+low)
  }
})

test('接水动作不从架上生成替身，放置和拾回的手部动画对应同一个物件',async t=>{
  geometry(t)
  if(!globalThis.Path2D){
    globalThis.Path2D=class {rect(){}}
    t.after(()=>{delete globalThis.Path2D})
  }
  const {movingCups}=await import('../src/render/water-models.js')
  const w=newHousehold(0),p=w.player.person,s=estate(w)
  initLife(s,w)
  moveZone(w.player,'hall',stops.mother,0)
  p.cupMotion='fill'
  const {cups}=s.life.drinking
  const placing=new WeakMap()
  const visual=()=>movingCups(cups,[p],placing)
  assert.equal(visual(),cups)
  p.cupMotion=''
  assert.equal(useWater(s,p,'take','cup2'),null)
  const target={zone:'hall',x:815,y:293,height:96.25}
  p.cupMotion='set'
  p.active={cupAction:'floor',cupLanding:target}
  const held=visual()[1]
  assert.deepEqual(held.contact,[815,293])
  assert.equal(held.height,target.height)
  assert.ok(!placing.has(p))
  assert.equal(held.id,cups[1].id)
  assert.equal(cups[1].place,'hand')
  Object.assign(cups[1],target,{holder:null,place:'floor'})
  Object.assign(p,{cupId:null,cupMotion:'take',cupProgress:.45,active:{cupTarget:'cup2'}})
  const picked=visual()[1]
  assert.equal(picked.id,held.id)
  assert.equal(picked.holder,p.id)
  assert.deepEqual(picked.contact,held.contact)
})

test('拿起四个独立架杯时，手接触的一帧与原杯底在世界空间重合',async t=>{
  geometry(t)
  const {actorRig}=await import('../src/render/actor-rig.js')
  const {cupPose,drinkingHand}=await import('../src/render/cup-motion.js')
  for(let i=0;i<4;i++){
    const w=newHousehold(0),p=w.player.person,s=estate(w)
    initLife(s,w)
    for(const q of w.all)q.absent=q!==p
    const c=s.life.drinking.cups[i]
    moveZone(w.player,'hall',shelfStand(i),-Math.PI/2)
    assert.equal(handleWater(s,w.player,'take',c.id,()=>{}),null)
    const rig=actorRig(new T.Group(),p.profile.appearance.model)
    const hold=drinkingHand(rig,new T.Object3D())
    const [x,y]=shelfFoot(i)
    for(let f=0;f<24;f++){
      advanceLife(s,w,1/60)
      w.tick(1/60)
      rig.cupPose=cupPose(p,[{...c,place:'hand',holder:p.id,pickup:'kitchen',contact:[x,y]}])
      rig.update(p,1/60)
      hold(rig.cupPose,1/60,p)
    }
    const at=rig.cupHandle.parent.getWorldPosition(new T.Vector3()).multiplyScalar(actorScale(p))
    const z=(y+counterHeight*Math.sqrt(1-depth*depth)-feet(p))/depth
    const d=Math.hypot(at.x+p.x-x,at.y-counterHeight,at.z-z)
    assert.ok(d<1,i+' '+d)
  }
})
