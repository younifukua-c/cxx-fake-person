import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {manualWalk} from '../src/core/manual-walk.js'
import {moveZone} from '../src/core/grounds.js'
import {depth} from '../src/core/country-space.js'
import {level,standingPoint,stops} from '../src/core/room.js'
import {homeWindows} from '../src/core/home-windows.js'
import {sillPlant} from '../src/core/step-over.js'
import {walkY} from '../src/core/walk-plane.js'

// A line from the sofa arm to the open floor in front of the west window.
// Walking on this bearing must not require automatic detours or a vault.
const arm=[560,730],west=[280,645]
test('客厅矮墙与扶手之间手动双向直走，途中没有隐形阻挡',()=>{
  for(const [from,to] of [[arm,west],[west,arm]]){
    const world=newHousehold(1),run=estate(world)
    initLife(run,world)
    const actor=world.player,p=actor.person
    const dx=to[0]-from[0],dz=(to[1]-from[1])/depth,distance=Math.hypot(dx,dz)
    moveZone(actor,'hall',from,Math.atan2(dz,dx))
    const keys=manualWalk(world,run)
    let walked=0
    for(let frame=0;frame<240&&walked<distance;frame++){
      keys.steer(dx,dz,false)
      actor.tick(1/60)
      const x=p.x-from[0],z=(p.y-from[1])/depth
      walked=(x*dx+z*dz)/distance
      assert.ok(Math.abs(x*dz-z*dx)/distance<1,'偏离空地直线 '+[p.x,p.y])
    }
    assert.ok(walked>=distance,'停在 '+[p.x,p.y])
    keys.stop()
    assert.ok(level.clear(from,to))
    assert.deepEqual(level.route(from,to),[to])
  }
})

test('按住前进遇凳角和墙柱，小幅调整方向也能收肩穿过窄道',()=>{
  for(const [x,y,dx] of [[910,585,0],[890,585,.018],[870,585,-.015],[910,557,0],[850,585,0]]){
    const world=newHousehold(1),run=estate(world)
    initLife(run,world)
    const actor=world.player,p=actor.person
    moveZone(actor,'hall',[x,y],Math.atan2(-1,dx))
    const keys=manualWalk(world,run)
    let squeeze=0
    for(let i=0;i<225&&p.y>461;i++){
      keys.steer(dx,-1,false)
      actor.tick(1/60)
      squeeze=Math.max(squeeze,Math.abs(p.gait.squeeze))
      assert.ok(level.walkable([p.x,p.y]))
    }
    assert.ok(p.y<=461&&squeeze>.45,'停在 '+[p.x,p.y]+' 收肩 '+squeeze)
    keys.stop()
    assert.ok(!p.walking)
  }
})

test('西窗到矮墙、沙发背到南窗的空地可踩，隔墙与家具仍实心',()=>{
  for(const at of [homeWindows.westWindow.at,homeWindows.loungeWindow.at,[sillPlant.x,sillPlant.y],
    [120,735],[300,650],[340,711],[531,753],[560,763],[621,777]]){
    assert.deepEqual(standingPoint(at),at)
  }
  assert.ok(level.clear([560,730],[560,800]))
  assert.ok(level.clear([130,690],[430,690]))
  for(const point of [[55,700],[300,750],[406,732],[448,754],[487,774],[655,615],[640,560]]){
    assert.equal(level.walkable(point),false,String(point))
  }
  assert.equal(level.clear([350,690],stops.store),false)
  assert.deepEqual(level.route([350,690],stops.store).at(-1),stops.store)
})

test('餐厅东侧可沿接待墙背面走向次卧，绕过圆凳与墙柱才进入客厅',()=>{
  const floor=(x,y)=>[x,walkY(x,y,'hall')]
  const east=floor(1040,407),start=[910,585]
  for(const at of [east,floor(900,462),floor(1100,420),floor(1010,350)]){
    assert.deepEqual(standingPoint(at),at)
  }
  assert.ok(level.clear(floor(850,450),floor(1095,450)))
  assert.ok(level.clear(east,floor(1040,350)))
  for(const at of [[943,544],[852,544],[910,533],[760,561],[785,584],floor(969,380)]){
    assert.equal(level.walkable(at),false,String(at))
  }
  for(const [from,to] of [[start,east],[east,start]]){
    assert.equal(level.clear(from,to),false)
    const route=level.route(from,to)
    assert.deepEqual(route.at(-1),to)
    assert.ok(route.some(([x,y])=>x<=820&&y>=520&&y<=555))
    let previous=from
    for(const point of route){
      assert.ok(level.clear(previous,point))
      previous=point
    }
  }
})
