import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {manualWalk} from '../src/core/manual-walk.js'
import {areas,moveZone,door} from '../src/core/grounds.js'
import {depth} from '../src/core/country-space.js'
import {walkY} from '../src/core/walk-plane.js'
import {mainPassage,sparePassage} from '../src/core/bedroom-passages.js'
import {primaryPassage} from '../src/core/primary-bath.js'
import {bathroomPassage} from '../src/core/wash-layout.js'
import {advanceJump,jumpHeadroom,tryJump} from '../src/core/player-jump.js'

function setup(at=[880,766],heading=0){
  const world=newHousehold(1),run=estate(world)
  initLife(run,world)
  const actor=world.player,p=actor.person
  for(const other of world.all)other.absent=other!==p
  moveZone(actor,'hall',at,heading)
  return {world,run,actor,p,keys:manualWalk(world,run)}
}

test('起跳是按世界尺度的重力抛物线，任意步长抵达相同高度，落地只响一次',()=>{
  for(const steps of [1,6,30,120]){
    const {p}=setup()
    assert.equal(tryJump(p),true)
    const {duration,velocity}=p.jump
    let contacts=0
    const advance=dt=>advanceJump(p,dt,()=>contacts++)
    for(let i=0;i<steps;i++)advance(duration/2/steps)
    assert.ok(Math.abs(p.jump.velocity)<1e-9)
    assert.ok(Math.abs(p.jump.height-38.75)<1e-9)
    assert.ok(Math.abs(velocity*2/duration-125*9.81)<1e-9)
    assert.equal(tryJump(p),false)
    advance(duration/2+.01)
    assert.equal(p.jump.height,0)
    assert.equal(p.jump.phase,1)
    assert.ok(p.jump.landing>0&&p.jump.landing<1)
    assert.equal(tryJump(p),false)
    advance(.2)
    assert.equal(p.jump,null)
    assert.equal(contacts,1)
    assert.equal(tryJump(p),true)
  }
})

test('步行跑动均保留水平路线和碰撞，空中不播放脚步，迎面遇硬墙不能跳穿',()=>{
  for(const run of [false,true]){
    const {world,keys,p}=setup()
    let sounds=0
    function frame(){
      const previous=[p.x,p.y]
      keys.steer(1,0,run)
      world.tick(1/60,()=>sounds++)
      assert.ok(areas.hall.clear(previous,[p.x,p.y]))
    }
    for(let i=0;i<20;i++)frame()
    const start=p.x
    assert.equal(p.running,run)
    assert.ok(tryJump(p))
    sounds=0
    let peak=0
    for(let i=0;i<60&&p.jump;i++){
      frame()
      if(!p.jump)break
      peak=Math.max(peak,p.jump.height)
      assert.equal(sounds,p.jump.phase===1?1:0)
    }
    assert.ok(p.x-start>40)
    assert.ok(Math.abs(peak-(run?48.75:43.75))<.1)
    assert.equal(p.jump,null)
  }
  // Sprint into the solid wall behind the store shelves, not the open
  // stretch of flooring between the sofa and the lounge window.
  const {world,keys,p}=setup([300,700],Math.PI/2)
  assert.equal(tryJump(p),true)
  for(let i=0;i<70;i++){
    keys.steer(0,1,true)
    world.tick(1/60)
    assert.ok(p.y<=730)
  }
})

test('门梁、前门和低吊灯限高，临时改向跑到门前也不会把头穿过上梁',()=>{
  const {actor,p,world}=setup()
  for(const door of [mainPassage,sparePassage,bathroomPassage,primaryPassage]){
    const [x,y]=door.point()
    assert.ok(jumpHeadroom(p,x,walkY(x,y,'hall'))<32)
  }
  assert.ok(jumpHeadroom(p,...door.hall)<40)
  assert.ok(jumpHeadroom(p,495,646)<jumpHeadroom(p))
  const point=out=>{
    const [x,y]=mainPassage.point(0,out)
    return [x,walkY(x,y,'hall')]
  }
  moveZone(actor,'hall',point(0),0)
  const own=p.height
  p.height=251
  assert.equal(tryJump(p),false)
  p.height=own
  assert.ok(tryJump(p))
  advanceJump(p,p.jump.duration/2)
  assert.ok(p.jump.height<=jumpHeadroom(p)+1e-8)
  advanceJump(p,1)
  moveZone(actor,'hall',point(-51),Math.PI/2-mainPassage.angle)
  assert.ok(tryJump(p))
  actor.go(point(78))
  for(let i=0;i<140;i++){
    world.tick(1/60)
    assert.ok(!p.jump||p.jump.height<=jumpHeadroom(p)+1e-8)
  }
  assert.deepEqual([p.x,p.y],point(78))
})

test('坐卧、爬梯、开门、双手有物和任务中均拒绝，路上起跳等落定才触发下一动作',()=>{
  const {actor,p,world}=setup()
  for(const key of ['seat','bed','rising','active','doorAction','transfer','holding','cupId','cupMotion',
    'feedCarry','houseCarry','heatGear','serving','fishing','recovery','reserved','private','absent','focus']){
    const busy={...p,[key]:key==='active'?{ladder:'up'}:true}
    assert.equal(tryJump(busy),false,key)
    assert.ok(!busy.jump)
  }
  let calls=0
  actor.go([889,766],()=>{assert.equal(p.jump,null);calls++})
  assert.ok(tryJump(p))
  assert.equal(actor.perform('handleItem',1,()=>{}),false)
  world.tick(.3)
  assert.equal(calls,0)
  world.tick(.7)
  assert.equal(calls,1)
  assert.deepEqual([p.x,p.y],[889,766])
})
