import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {depth} from '../src/core/country-space.js'
import {kitchenLayout,railHeight,pantryIcon,counterHeight} from '../src/core/kitchen-layout.js'
import {target,level} from '../src/core/room.js'
import {actorScale} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
import {useWater} from '../src/core/drinking.js'
import {shelfFoot,onShelf} from '../src/render/cup-positions.js'
import {spices,rackAt,season,jarsLeft} from '../src/core/seasoning.js'
import {spiceSlots,spiceRack} from '../src/core/spice-layout.js'
import {jarTarget} from '../src/ui/jar-target.js'
import {jarOption,seasoningMenu} from '../src/ui/seasoning.js'

const direct={hall:{x:0,y:0,scale:1}}

test('两层六瓶在真实斜俯视下露出标签，取走仅隐藏对应瓶，空位仍能指认',async t=>{
  const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
  const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
  t.after(()=>hook.deregister())
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){},putImageData(){},
    createImageData:(w,h)=>({data:new Uint8Array(w*h*4)})}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{delete globalThis.document})
  const {estateCraft,project,locate}=await import('../src/render/estate-craft.js')
  const {kitchenAndBath}=await import('../src/render/estate-kitchen.js')
  const {kitchenRack}=await import('../src/render/tableware.js')
  const {enamelCup}=await import('../src/render/enamel-cup.js')
  const {actorRig}=await import('../src/render/actor-rig.js')
  const {handleSocket}=await import('../src/render/house-reach.js')
  const {batchFittings}=await import('../src/render/estate-batches.js')
  const scene=new T.Scene(),a=estateCraft(scene),refresh=kitchenAndBath(a)
  a.flush()
  batchFittings(scene)
  const mitts=locate(new T.Group(),...kitchenLayout.rail,railHeight)
  kitchenRack(mitts)([])
  scene.add(mitts)
  const counter=scene.getObjectByName('Farmhouse kitchen')
  for(let i=0;i<4;i++){
    const {root}=enamelCup(scene)
    locate(root,...shelfFoot(i),counterHeight)
    root.scale.setScalar(.208)
    root.rotation.y=.47
    const local=counter.worldToLocal(root.position.clone())
    assert.ok(local.z-7>spiceRack.z+spiceRack.depth/2+1&&local.z+7<29,'杯子与架子分开且留在台面')
    assert.ok(onShelf(...shelfFoot(i)))
    assert.equal(jarTarget({},direct,...shelfFoot(i)),null)
  }
  scene.updateMatrixWorld(true)
  const {w,p}=household()
  const node=locate(new T.Group(),p.x,feet(p)),rig=actorRig(node,p.profile.appearance.model)
  const towardsEye=new T.Vector3(0,depth,Math.sqrt(1-depth*depth))
  for(const slot of spiceSlots){
    refresh(false,null)
    const jar=scene.getObjectByName(slot.id)
    const label=jar.localToWorld(new T.Vector3(0,slot.label,0))
    const [x,y]=project(label)
    for(const dx of [-5,0,5])for(const dy of [-4,0,4]){
      const pos=label.clone().add(new T.Vector3(dx,-dy/Math.sqrt(1-depth*depth),0))
      const ray=new T.Raycaster(pos.addScaledVector(towardsEye,600),towardsEye.clone().negate())
      const hit=ray.intersectObject(scene).find(h=>!h.object.material.transparent)
      assert.equal(hit?.object.parent.name,slot.id,'未能直接看到 '+slot.id)
    }
    for(const scale of [1.56,2.5,5,12]){
      const frame={hall:{x:901-x*scale,y:465-y*scale,scale}}
      for(const height of [2,slot.label,slot.h+2.5]){
        const [,v]=project(jar.localToWorld(new T.Vector3(0,height,0)))
        const point=jarTarget({},frame,901,frame.hall.y+v*scale)
        assert.equal(point?.id,slot.id)
        assert.ok(Math.hypot(point.x-901,point.y-465)<1e-7)
      }
    }
    refresh(false,slot.id)
    for(const id of spices)assert.equal(scene.getObjectByName(id).visible,id!==slot.id)
    assert.equal(jarTarget({pantry:{held:slot.id}},direct,x,y)?.id,slot.id)
    // Both the occupied and the empty slot retain the same physical grip.
    for(const held of [null,slot.id]){
      moveZone(w.player,'hall',rackAt,Math.atan2(label.z-node.position.z,label.x-node.position.x))
      w.player.perform('handleItem',.82,()=>{})
      Object.assign(p.active,{spiceJar:slot.id,homeReach:{moving:true}})
      let samples=0,error=0
      for(let i=0;i<120&&p.active;i++){
        w.player.tick(1/60)
        if(!p.active)break
        refresh(false,held,[p])
        node.scale.setScalar(1)
        rig.update(p,1/60)
        node.scale.setScalar(actorScale(p))
        rig.root.updateWorldMatrix(true,true)
        const stage=p.phase/p.active.duration
        if(stage<.3||stage>.9)continue
        samples++
        error=Math.max(error,handleSocket(rig.limbs[0].hand).distanceTo(label))
      }
      assert.ok(samples>15&&error<1,[slot.id,held,samples,error].join(' '))
    }
  }
})

test('从餐厅走到架前再走到杯子可实际拿杯归位，不触发调味',()=>{
  const {w,s,p,meal}=household()
  moveZone(w.player,'hall',[800,365],0)
  for(const point of [rackAt,kitchenLayout.drink]){
    assert.ok(level.walkable(point))
    let arrived=false
    w.player.go(point,()=>{arrived=true})
    for(let n=0;n<1200&&!arrived;n++)w.player.tick(1/60)
    assert.ok(arrived)
    assert.ok(Math.hypot(p.x-point[0],p.y-point[1])<1)
  }
  assert.equal(useWater(s,p,'take'),null)
  assert.ok(p.cupId)
  assert.equal(jarOption(s,p,'salt').blocked,true)
  assert.equal(useWater(s,p,'wash'),null)
  assert.ok(!p.cupId)
  assert.ok(!s.life.pantry?.held&&!meal.seasonings)
})

test('瓶间空隙交回架子，其他视图和未开局时不命中',()=>{
  assert.equal(target(...pantryIcon.slice(2))?.[0],'pantry')
  assert.equal(jarTarget({},direct,...pantryIcon.slice(2)),null)
  const halfGap=(spiceSlots[1].x-spiceSlots[0].x)/2
  for(const {x,y} of spiceSlots){
    assert.equal(jarTarget({},direct,x+halfGap,y),null)
    assert.equal(jarTarget({},direct,x-halfGap,y),null)
    assert.equal(jarTarget({},null,x,y),null)
    assert.equal(jarTarget({},direct.hall,x,y),null)
    assert.equal(jarTarget(null,direct,x,y),null)
  }
})

function household(){
  const w=newHousehold(31),s=estate(w),p=w.player.person
  initLife(s,w)
  const meal=s.life.plan.meals[0]
  meal.began=s.minute
  moveZone(w.player,'hall',rackAt,0)
  return {w,s,p,meal}
}

test('单瓶拿放各执行一次，不能偷换另一瓶或自动调味，架子菜单仍保留',t=>{
  const {w,s,p,meal}=household()
  let saves=0
  globalThis.document={getElementById:()=>({})}
  t.after(()=>{delete globalThis.document})
  t.mock.timers.enable({apis:['setTimeout']})
  const menu=seasoningMenu(s,w,(point,done)=>w.player.go(point,done),()=>saves++)
  function run(id,verb){
    const option=jarOption(s,p,id)
    assert.equal(option.id,'spice-'+verb+'-'+id)
    assert.equal(option.blocked,false)
    assert.equal(option.shape,'jar')
    const before=saves
    menu.choose(option.id)
    for(let i=0;i<100&&!p.active;i++)w.player.tick(.02)
    assert.equal(p.active?.spiceJar,id)
    assert.ok(p.active.homeReach.moving)
    assert.equal(saves,before)
    for(let i=0;i<150;i++)w.player.tick(.02)
    assert.equal(saves,before+1)
  }
  for(const id of spices){
    const count=jarsLeft(s.life,id)
    assert.equal(menu.options('pantry').length,6)
    run(id,'take')
    assert.equal(s.life.pantry.held,id)
    assert.equal(menu.options('pantry').length,1)
    const other=spices.find(name=>name!==id)
    assert.equal(jarOption(s,p,other).blocked,true)
    assert.equal(season(s,p,'take',other),'missing')
    assert.equal(season(s,p,'return',other),'missing')
    run(id,'return')
    assert.equal(s.life.pantry.held,null)
    assert.equal(jarsLeft(s.life,id),count)
    assert.equal(meal.seasonings,undefined)
  }
})

test('打断拿取、双手占用、瓶空均不改变腰包和锅',()=>{
  const {w,s,p,meal}=household()
  const menu=seasoningMenu(s,w,(point,done)=>w.player.go(point,done),()=>assert.fail('不应保存'))
  menu.choose(jarOption(s,p,'salt').id)
  for(let i=0;i<100&&!p.active;i++)w.player.tick(.02)
  assert.ok(p.active)
  w.player.stop()
  for(let i=0;i<150;i++)w.player.tick(.02)
  assert.ok(!s.life.pantry?.held)
  for(const key of ['fishing','feedCarry','cupId','houseCarry','serving','heatGear','jump']){
    assert.equal(jarOption(s,{...p,[key]:true},'salt').blocked,true,key)
  }
  s.life.pantry={left:{salt:0}}
  assert.equal(jarOption(s,p,'salt').blocked,true)
  assert.equal(jarOption(s,p,'pepper').blocked,false)
  assert.equal(jarOption(s,p,'nonsense'),null)
  assert.equal(meal.seasonings,undefined)
})
