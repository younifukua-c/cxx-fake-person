import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {feet,walkY} from '../src/core/walk-plane.js'
import {level} from '../src/core/room.js'
import {bathroomEntry as entry} from '../src/core/estate-layout.js'
import {bathroomPassage,vanityRim,bathFixtureAt,bathFixtures} from '../src/core/wash-layout.js'
import {depth} from '../src/core/country-space.js'
import {counterHeight} from '../src/core/kitchen-layout.js'
import {homeWindows} from '../src/core/home-windows.js'

const aliases={
  '/three/three.module.js':'three',
  '/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'
}
async function fittings(t){
  const hook=registerHooks({resolve:(key,context,next)=>next(aliases[key]??key,context)})
  t.after(()=>hook.deregister())
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old})
  const {estateCraft}=await import('../src/render/estate-craft.js')
  const {kitchenAndBath}=await import('../src/render/estate-kitchen.js')
  const {bathroomDoor}=await import('../src/render/bathroom-door.js')
  const {batchFittings}=await import('../src/render/estate-batches.js')
  const scene=new T.Scene(),a=estateCraft(scene),update=kitchenAndBath(a)
  const open=bathroomDoor(a,scene)
  a.flush()
  batchFittings(scene)
  scene.updateMatrixWorld(true)
  return {get:name=>scene.getObjectByName(name),update,open}
}
const bounds=o=>{
  o.updateWorldMatrix(true,true)
  const box=new T.Box3()
  o.traverseVisible(c=>{if(c.isMesh&&!c.material.transparent)box.expandByObject(c,true)})
  return box
}
function sample(unit,x,z=6){
  const ray=new T.Raycaster(unit.localToWorld(new T.Vector3(x,130,z)),new T.Vector3(0,-1,0))
  const hit=ray.intersectObject(unit,true).find(h=>h.object.visible&&!h.object.material.transparent)
  return hit.point.y
}

test('双钢槽和两处台下盆有真实开孔，实体洁具不重叠，水流和按压瓶跟随进度',async t=>{
  const {get,update}=await fittings(t)
  const sink=get('Kitchen double sink')
  assert.ok(Math.abs(sample(sink,6)-counterHeight)<.01)
  assert.ok(sample(sink,-27)<counterHeight-20)
  assert.ok(sample(sink,30)<counterHeight-17)
  for(const name of ['Washstand','Family washstand']){
    const top=get(name).getObjectByName('Undermount basin')
    assert.ok(Math.abs(sample(top,32)-vanityRim)<.01)
    assert.ok(sample(top,12)<vanityRim-18)
  }
  const toilet=bounds(get('Water closet')),basin=bounds(get('Washstand')),tub=bounds(get('Bathtub'))
  assert.ok(toilet.max.x<basin.min.x&&basin.max.z<tub.min.z)
  assert.ok(toilet.max.z<tub.min.z)
  for(const [name,id] of [['Shampoo','shampoo'],['Body wash','gel']]){
    const {x,y,z}=get(name).localToWorld(new T.Vector3(0,11,0))
    const v=z*depth-y*Math.sqrt(1-depth*depth)
    assert.equal(bathFixtureAt(x,v),id)
    const [,,u,w]=bathFixtures[id].icon
    assert.ok(Math.hypot(x-u,v-w)<.01)
  }
  assert.ok(bounds(get('Shampoo')).max.x<bounds(get('Body wash')).min.x)
  const running=where=>get(where).getObjectByName('Water stream').visible
  const bath={plan:{indoor:{mode:'full',started:100,until:200}},bodyMinute:119}
  update(false,null,[{zone:'hall',active:{washing:'basin',started:true}}],null,bath)
  assert.ok(running('Bathtub')&&running('Kitchen double sink')&&!running('Washstand'))
  const water=get('Bath water'),low=water.position.y
  bath.bodyMinute=132
  update(false,null,[],null,bath)
  assert.ok(water.visible&&water.position.y>low&&!running('Bathtub')&&!running('Kitchen double sink'))
  const height=name=>bounds(get(name)).max.y
  assert.ok(height('Shampoo')<height('Body wash'))
  bath.bodyMinute=146
  update(false,null,[],null,bath)
  assert.ok(height('Body wash')<height('Shampoo'))
  update(false)
  assert.ok(!water.visible)
})

test('前台斜看闭合卫浴门的双轨止口、过梁和门槛均无透空，门厅高窗避开衣帽架',async t=>{
  const {get,open}=await fittings(t)
  const door=get('Bathroom door')
  open(0,[])
  door.updateWorldMatrix(true,true)
  // Project from both sides of the meeting stile through the two tracks.
  for(const dx of [-.8,0,.8])for(const y of [1,65,114,198,254]){
    for(let x=-30;x<=30;x++){
      const ray=new T.Raycaster(door.localToWorld(new T.Vector3(x-dx*49,y,14)),
        new T.Vector3(dx,0,-1).normalize())
      assert.ok(ray.intersectObject(door,true).length,`through gap at ${x}, ${y}, ${dx}`)
    }
  }
  const w=homeWindows.landingWindow
  assert.ok(w.low-4>210)
  assert.ok(w.handle[0]+7<250)
  assert.ok(level.walkable(w.at))
  const leaf=door.getObjectByName('Left pocket door')
  function onLanding(u){
    const [x,y]=bathroomPassage.point(u,82)
    return [x,walkY(x,y,'hall')]
  }
  for(let i=-72;i<=72;i+=4){
    const [x,y]=onLanding(i)
    open(1+i/100,[{x,y,zone:'hall',walking:true,goal:onLanding(92)}])
    assert.equal(leaf.position.x,-entry.width/4)
  }
})

test('两条路线都穿过卫生间门洞，滑门完全退开，不侵入窗台，离开后合拢',async t=>{
  const {get,open}=await fittings(t)
  assert.deepEqual(entry.wall,homeWindows.landingWindow.wall)
  const leaf=get('Bathroom door').getObjectByName('Left pocket door')
  const window=homeWindows.landingWindow
  let time=0
  for(const to of [entry.mirror,entry.tub]){
    const p={x:entry.at[0],y:entry.at[1],zone:'hall',walking:true,goal:to}
    let passed=false
    for(const [x,y] of level.route(entry.at,to)){
      const {x:u,y:v}=p
      assert.ok(level.clear([u,v],[x,y]))
      for(let i=1;i<=80;i++){
        p.x=u+(x-u)*i/80
        p.y=v+(y-v)*i/80
        open(time+=1/90,[p])
        const [along,out]=bathroomPassage.local(p.x,feet(p))
        if(out>15||out< -70)continue
        passed=true
        assert.ok(Math.abs(along)+30<entry.width/2)
        assert.ok(leaf.position.x-entry.width/4>entry.width/2)
        assert.ok(leaf.position.x+entry.width/4+entry.center<window.x-window.width/2)
      }
    }
    assert.ok(passed)
    assert.deepEqual([p.x,p.y],to)
    p.walking=false
    for(let frame=0;frame<60;frame++)open(time+=1/60,[p])
    assert.equal(leaf.position.x,-entry.width/4)
  }
})
