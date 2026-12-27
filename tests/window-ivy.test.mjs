import {cupSource} from '../src/core/cup-sources.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {stops} from '../src/core/room.js'
import {heldCup,useWater} from '../src/core/drinking.js'
import {actorScale,depth} from '../src/core/gait.js'
import {sillPlant} from '../src/core/step-over.js'
import {careForIvy,ivyMoisture} from '../src/core/window-ivy.js'

function start(fill=true,at=[1020,674],seed=0){
  const w=newHousehold(seed,true),s=estate(w),actor=w.player,p=actor.person
  initLife(s,w)
  for(const q of w.all)q.absent=q!==p
  if(fill){
    moveZone(actor,'hall',stops.mother,0)
    assert.equal(useWater(s,p,'take','cup1'),null)
    moveZone(actor,'hall',cupSource('basin').at,0)
    assert.equal(useWater(s,p,'fill','basin'),null)
  }
  moveZone(actor,'hall',at,Math.PI/2)
  const notices=[],care=()=>careForIvy(s,actor,(...result)=>notices.push(result))
  function until(done,frame=()=>{}){
    for(let i=0;i<650&&!done();i++){
      w.tick(1/60)
      frame()
    }
    assert.ok(done(),'Ivy interaction did not finish')
  }
  return {s,actor,p,cup:heldCup(s,p),care,notices,until}
}

test('南窗空手走近触土，湿度由家中时钟推进，手持清水只扣实际浇入量',()=>{
  const dry=start(false)
  dry.care()
  assert.ok(dry.p.walking)
  dry.until(()=>dry.p.active?.started)
  assert.equal(dry.p.active.homeReach.h,sillPlant.soilHeight)
  assert.equal(dry.p.active.rootWater,undefined)
  dry.until(()=>dry.notices.length)
  assert.deepEqual(dry.notices,[['management.ivy.dry']])
  assert.equal(dry.s.life.windowIvy,undefined)
  const {s,p,cup,care,until,notices}=start()
  const stock=s.stock.water
  care()
  until(()=>p.active?.started)
  const done=p.active.then
  assert.equal(cup.ml,300)
  assert.equal(p.active.rootWater,135)
  until(()=>notices.length)
  done()
  assert.deepEqual(notices,[['management.ivy.poured',135]])
  assert.equal(cup.ml,165)
  assert.equal(s.stock.water,stock)
  assert.equal(ivyMoisture(s.life),.8)
  care()
  assert.equal(notices.at(-1)[0],'management.ivy.wet')
  assert.equal(cup.ml,165)
  s.life.plan.day++
  assert.equal(ivyMoisture(s.life),.64)
  s.life.plan.day+=10
  assert.equal(ivyMoisture(s.life),0)
})

test('改道、动作取消、脏杯、空杯和换人持杯都不扣水，余水不足时不会凭空补足',()=>{
  const {s,p,cup,actor,care,until,notices}=start()
  care()
  actor.go([1010,668])
  until(()=>!p.walking)
  assert.equal(notices.length,0)
  care()
  until(()=>p.active?.started)
  actor.stop()
  assert.equal(cup.ml,300)
  cup.dirty=true
  care()
  assert.equal(notices.pop()[0],'cup.dirty')
  cup.dirty=false
  cup.ml=0
  care()
  assert.equal(notices.pop()[0],'cup.empty')
  cup.ml=24
  care()
  until(()=>p.active?.started)
  cup.holder='dad'
  until(()=>!p.active)
  assert.equal(s.life.windowIvy,undefined)
  assert.equal(cup.ml,24)
  cup.holder=p.id
  care()
  until(()=>notices.length)
  assert.equal(cup.ml,0)
  assert.equal(s.life.windowIvy.ml,129)
})

test('实体手持杯从三条路线走近，水柱落点在盆内且不穿盆底，湿润只改变这盆土',async t=>{
  const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
  const hooks=registerHooks({resolve:(id,c,next)=>next(aliases[id]??id,c)})
  const old=globalThis.document
  t.after(()=>{hooks.deregister();if(old)globalThis.document=old;else delete globalThis.document})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},{get:(o,k)=>o[k]??(()=>ctx)})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const {actorRig}=await import('../src/render/actor-rig.js')
  const {cupPose,drinkingHand}=await import('../src/render/cup-motion.js')
  const {windowPlanter,dampenPlanter}=await import('../src/render/eye-planter.js')
  const {estateCraft}=await import('../src/render/estate-craft.js')
  const scene=new T.Scene(),craft=estateCraft(scene),base=craft.surfaces.earth
  const original=base.color.clone()
  for(const at of [[1020,674],[1285,685],[604,735]]){
    const {s,p,care,until,notices}=start(true,at,17)
    const pot=windowPlanter(craft,scene)
    const soil=pot.getObjectByName('Ivy potting soil')
    const dry=soil.material.color.clone()
    const rig=actorRig(new T.Group(),p.profile.appearance.model)
    const hold=drinkingHand(rig,new T.Object3D())
    let hits=0
    care()
    until(()=>notices.length,()=>{
      rig.cupPose=cupPose(p,s.life.drinking.cups)
      rig.update(p,1/60)
      hold(rig.cupPose,1/60,p)
      dampenPlanter(pot,s.life,p)
      const stream=rig.root.getObjectByName('Water from cup')
      if(!stream?.visible)return
      const pos=stream.geometry.attributes.position
      const bottom=stream.localToWorld(new T.Vector3().fromBufferAttribute(pos,pos.count-1)).multiplyScalar(actorScale(p))
      assert.ok(bottom.y>=sillPlant.soilHeight-.01)
      if(bottom.y<=sillPlant.soilHeight+.01){
        hits++
        assert.ok(Math.hypot(bottom.x+p.x-sillPlant.x,bottom.z+(p.y-sillPlant.y)/depth)<soil.geometry.parameters.radiusTop)
      }
    })
    assert.ok(hits>=10)
    assert.ok(soil.material.color.r<dry.r&&base.color.equals(original))
  }
})
