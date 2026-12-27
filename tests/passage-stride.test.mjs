import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {depth} from '../src/core/gait.js'
import {manualWalk} from '../src/core/manual-walk.js'
import {mainPassage,sparePassage,passage} from '../src/core/bedroom-passages.js'
import {bedrooms,bedroomItems,mattresses,bedLength} from '../src/core/bedroom-layout.js'
import {bathroomPassage} from '../src/core/wash-layout.js'
import {primaryPassage} from '../src/core/primary-bath.js'
import {passageStatus} from '../src/core/room-sight.js'
import {bathroomEntry} from '../src/core/estate-layout.js'
import {level} from '../src/core/room.js'
import {feet,walkY} from '../src/core/walk-plane.js'
import {clearBoot} from '../src/core/step-over.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const floor=([x,y])=>[x,walkY(x,y,'hall')]
const dt=1/60
function setup(id='zhou'){
  const world=newHousehold(0),run=estate(world)
  initLife(run,world)
  const actor=world.people[id],p=actor.person
  for(const q of world.all)q.absent=q!==p
  p.daily=true
  return {world,run,actor,p}
}

test('主卧两侧可从床尾绕行，沿西侧按键走到床头柜前，不穿过床架和主卫墙',()=>{
  const {foot,yaw,wall}=bedrooms.family
  const {axis,width}=mattresses.familyBed
  const bed=passage('familyBed',...wall,axis,width)
  const side=axis-width/2-60,far=axis+width/2+63
  const start=floor(foot(side,bedLength+120))
  const {world,run,p,actor}=setup()
  assert.ok(level.walkable(floor(foot(side,150))))
  assert.ok(level.walkable(floor(foot(far,150))))
  assert.ok(!level.clear(floor(foot(side,150)),floor(foot(far,150))))
  const heading=-yaw-Math.PI/2
  moveZone(actor,'hall',start,heading)
  const keys=manualWalk(world,run)
  for(let i=0;i<245;i++){
    keys.steer(Math.cos(heading),Math.sin(heading),false)
    actor.tick(dt)
    assert.ok(primaryPassage.local(p.x,feet(p))[1]<-35)
  }
  keys.stop()
  const [x,y]=foot(side,135)
  assert.ok(Math.hypot(x-p.x,(y-feet(p))/depth)<18)
  const goal=floor(foot(far,150))
  const route=level.route([p.x,p.y],goal)
  assert.ok(route.length>2)
  assert.deepEqual(route.at(-1),goal)
  let done=0
  actor.go(goal,()=>done++)
  for(let i=0;i<490;i++){
    actor.tick(dt)
    const [along,out]=bed.local(p.x,feet(p))
    assert.ok(Math.abs(along)>width/2+32||out>bedLength+48)
  }
  assert.equal(done,1)
})

test('次卧门口去床头柜和衣柜，人物侧身绕开两张床的床尾立柱',()=>{
  const {actor,p}=setup('mom')
  const frames=[mattresses.ownBed,mattresses.spareBed].map(({axis,width})=>
    passage('bed',...bedrooms.twin.wall,axis,width))
  for(const id of ['twinDrawer','twinCloset']){
    moveZone(actor,'hall',bedroomItems.twinDoor.at,-Math.PI/2)
    const goal=bedroomItems[id].at
    actor.go(goal)
    for(let i=0;i<540&&p.walking;i++){
      actor.tick(dt)
      for(const bed of frames){
        const [x,z]=bed.local(p.x,feet(p))
        // Frame sides extend 5 units past the mattress. The end posts
        // start 16 units from the wall and extend 5.5 beyond the foot.
        const distance=Math.hypot(Math.max(0,Math.abs(x)-bed.width/2-5),Math.max(0,z-bedLength-21.5))
        assert.ok(distance>=24,id+' '+distance)
      }
    }
    assert.deepEqual([p.x,p.y],goal)
  }
})

test('四道门进出各取中轴及两侧偏移，按住向前能对准门洞，不走过墙体',()=>{
  const {world,run,actor,p}=setup()
  for(const d of [mainPassage,sparePassage,bathroomPassage,primaryPassage]){
    for(const side of [-1,1])for(const offset of [0,23,32,-23,-32,-40]){
      const yaw=-d.angle-side*Math.PI/2
      moveZone(actor,'hall',floor(d.point(offset,side*87)),yaw)
      const local=()=>d.local(p.x,feet(p))
      const keys=manualWalk(world,run)
      for(let i=0;i<120&&local()[1]*side>=-59;i++){
        const prev=[p.x,p.y]
        keys.steer(Math.cos(yaw),Math.sin(yaw),false)
        actor.tick(dt)
        assert.ok(level.clear(prev,[p.x,p.y]))
        const [u,v]=local()
        if(Math.abs(v)<18)assert.ok(Math.abs(u)+25<d.width/2,d.name)
      }
      assert.ok(local()[1]*side<-59,d.name+' '+side+' '+offset)
      keys.stop()
      assert.ok(!p.walking)
    }
  }
})

test('正对门外实墙、主卫被占用，都不能借门口校正穿过去',()=>{
  for(const occupied of [false,true]){
    const {world,run,p,actor}=setup()
    const d=primaryPassage,yaw=-d.angle+Math.PI/2
    moveZone(actor,'hall',floor(d.point(occupied?18:80,-100)),yaw)
    const keys=manualWalk(world,run)
    if(occupied)run.life.plan.primary={id:'dad'}
    for(let i=0;i<120;i++){
      keys.steer(Math.cos(yaw),Math.sin(yaw),false)
      actor.tick(dt)
      assert.ok(d.local(p.x,feet(p))[1]<0)
    }
    if(!occupied)assert.ok(!p.walking)
    else{
      delete run.life.plan.primary
      for(let i=0;i<120;i++){keys.steer(Math.cos(yaw),Math.sin(yaw),false);actor.tick(dt)}
      assert.ok(d.local(p.x,feet(p))[1]>60)
    }
  }
})

test('公卫占用时按住前进不推门，松手可以转身离开，腾空后可直接通过',()=>{
  const d=bathroomPassage,yaw=-d.angle-Math.PI/2
  for(const retreat of [true,false]){
    const {world,run,p,actor}=setup()
    moveZone(actor,'hall',floor(d.point(0,84)),yaw)
    run.life.plan.indoor={id:'dad'}
    const keys=manualWalk(world,run)
    const out=()=>d.local(p.x,feet(p))[1]
    function walk(direction){
      keys.steer(direction*Math.cos(yaw),direction*Math.sin(yaw),false)
      actor.tick(dt)
    }
    for(let i=0;i<130;i++){
      walk(1)
      assert.ok(out()>45)
      assert.equal(passageStatus(d,p),0)
    }
    assert.equal(p.speed,0)
    if(retreat)keys.stop()
    else delete run.life.plan.indoor
    for(let i=0;i<120;i++)walk(retreat?-1:1)
    assert.ok(retreat?out()>85:out()<-65)
    keys.stop()
  }
})

test('公卫门外的人物保留原目标和到达回调，排队期间不穿门',()=>{
  const {run,actor,p}=setup('mom')
  const d=bathroomPassage
  moveZone(actor,'hall',floor(d.point(-18,85)),-d.angle-Math.PI/2)
  run.life.plan.indoor={id:'dad'}
  let done=0
  actor.go(bathroomEntry.mirror,()=>done++)
  for(let i=0;i<150;i++)actor.tick(dt)
  assert.equal(done,0)
  assert.ok(d.local(p.x,feet(p))[1]>45)
  assert.equal(passageStatus(d,p),0)
  delete run.life.plan.indoor
  for(let i=0;i<350;i++)actor.tick(dt)
  assert.deepEqual([p.x,p.y],bathroomEntry.mirror)
  assert.equal(done,1)
})

for(const id of ['zhou','mom','dad']){
  test(id+' 经过窄处转肩、侧行，离开后恢复，保留原目的地与到达动作',()=>{
    const {actor,p}=setup(id)
    const rig=actorRig(new T.Group(),p.profile.appearance.model)
    const d=primaryPassage
    moveZone(actor,'hall',floor(d.point(30,-90)),-d.angle+Math.PI/2)
    let peak=0,rotation=0,done=0
    actor.go(floor(d.point(0,89)),()=>done++)
    for(let i=0;i<180;i++){
      actor.tick(dt)
      rig.update(p,dt)
      peak=Math.max(peak,Math.abs(p.gait.squeeze))
      const turn=rig.spine.rotation.y+rig.pelvis.rotation.y
      rotation=Math.max(rotation,turn*Math.sign(p.gait.squeeze))
    }
    assert.ok(peak>.66&&rotation>.36)
    assert.equal(done,1)
    assert.equal(p.gait.squeeze,0)
    assert.ok(!p.walking)
  })
  test(id+' 真实掉落物触发抬脚，越过箱盖后脚底回落，拿走后不残留',()=>{
    const {run,actor,p}=setup(id)
    const item={x:1010,y:688,zone:'hall',yaw:0}
    run.life.houseItems={firstAid:item}
    moveZone(actor,'hall',[875,688],0)
    actor.go([1210,701])
    let peak=0,samples=0
    const previous=[0,0]
    for(let i=0;i<300;i++){
      actor.tick(dt)
      const g=p.gait
      peak=Math.max(peak,g.stepRise)
      for(const [j,leg] of g.legs.entries()){
        const h=leg.lift*g.scale
        if(Math.abs((leg.y-item.y)/depth)<19&&Math.abs(leg.x-item.x)<24){
          samples++
          assert.ok(h>21,id+' '+i+' '+h)
        }
        assert.ok(Math.abs(h-previous[j])<11)
        previous[j]=h
      }
    }
    assert.ok(samples>0&&peak>.92)
    assert.ok(!p.walking&&p.x===1210&&p.y===701)
    assert.equal(p.gait.stepRise,0)
    assert.equal(previous[0]+previous[1],0)
    const clear=()=>clearBoot(p,{x:950,y:688},{x:1070,y:688})
    assert.ok(clear()>0)
    item.carrier=p.id
    assert.equal(clear(),0)
    delete item.carrier
    item.zone='yard'
    assert.equal(clear(),0)
  })
  test(id+' 手电筒和药箱相邻时沿同一路线挪动箱子，脚点不因物品顺序突跳',()=>{
    const {run,actor,p}=setup(id)
    const box={x:955,y:688,zone:'hall',yaw:Math.PI/2}
    run.life.gear={flashlight:{...box,x:1120}}
    run.life.houseItems={firstAid:box}
    for(;box.x<=1085;box.x+=5){
      moveZone(actor,'hall',[875,688],0)
      const prev=p.gait.legs.map(leg=>leg.x)
      actor.go([1210,701])
      for(let i=0;i<210;i++){
        actor.tick(dt)
        const g=p.gait
        for(const [j,leg] of g.legs.entries()){
          assert.ok(Math.abs(leg.x-prev[j])<19)
          prev[j]=leg.x
          if(Math.abs(leg.x-box.x)<12&&Math.abs((leg.y-box.y)/depth)<16)
            assert.ok(leg.lift*g.scale>21,id+' '+box.x+' '+i)
        }
      }
    }
  })
}
