import assert from 'node:assert/strict'
import test from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {door,enterZone,sites} from '../src/core/grounds.js'
import {doorAmount} from '../src/core/doorways.js'
import {atBarn} from '../src/core/estate-layout.js'
import {barnStops,hayloft,loftLanding,inBarn} from '../src/core/barn-space.js'
import {barnOffset,climb} from '../src/core/barn-ladder.js'
import {chores,choreSpot,obstacle,finishChore} from '../src/core/yard-work.js'
import {feedLimit,feedSpots,feedStatus,hayPortions,kernels} from '../src/core/livestock.js'

function game(saved){
  const world=saved?restoreWorld(saved):newHousehold(4)
  const s=saved?saved.estate:estate(world)
  const h=world.player,p=h.person
  if(!saved){
    initLife(s,world)
    s.weather={id:'clear'}
    p.nature.caution=50
  }
  let opening=false
  const feed=()=>feedStatus(s.life,s.day)
  function reload(){
    return game(JSON.parse(JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{}))))
  }
  function until(condition){
    for(let i=0;i<2400&&!condition();i++){
      advanceLife(s,world,1/60)
      h.tick(1/60)
      const amount=doorAmount(s.life,'barn')
      if(amount>0&&amount<1)opening=true
    }
    assert.ok(condition(),'在 '+[p.x,p.y]+' 等待 '+condition)
  }
  function walk(at){
    let done=false
    h.go(at,()=>{done=true})
    until(()=>done)
    assert.ok(Math.hypot(at[0]-p.x,at[1]-p.y)<2,'走到 '+at)
  }
  function enter(){
    walk(door.hall)
    assert.ok(enterZone(world,h,'yard'))
    walk(sites.barn.at)
    assert.equal(doorAmount(s.life,'barn'),0)
    walk(barnStops.entry.at)
    assert.ok(opening&&inBarn(p.x,p.y))
  }
  function start(id){
    const {task,seconds}=chores[id],day=s.day
    assert.equal(obstacle(s,p,id),'',id)
    let completed=0
    assert.notEqual(h.perform(task,seconds,()=>{
      assert.ok(finishChore(s,world,p,id,day),id)
      completed++
    }),false)
    p.active.chore=id
    p.target=choreSpot(id,p).face
    return ()=>completed
  }
  function work(id){
    const count=start(id)
    until(()=>!p.active)
    assert.equal(count(),1)
    assert.equal(finishChore(s,world,p,id,s.day),false,'重复结算 '+id)
  }
  return {h,p,s,walk,until,enter,feed,reload,start,work}
}

test('从前厅进仓，登梯取草，抱草下楼进牛栏，读档续吃且每撮只消耗一次',()=>{
  let g=game()
  g.enter()
  assert.equal(climb(g.h,true),false)
  g.walk(barnStops.ladder.at)
  assert.ok(climb(g.h,true))
  const midway=()=>barnOffset(g.p)[1]>0&&barnOffset(g.p)[1]<hayloft.height
  g.until(midway)
  const interrupted=g.reload()
  assert.ok(!interrupted.p.active&&!interrupted.p.onLoft)
  assert.equal(barnOffset(interrupted.p)[1],0)
  assert.ok(climb(interrupted.h,true))
  g.until(()=>g.p.onLoft)
  assert.equal(barnOffset(g.p)[1],hayloft.height)
  assert.equal(obstacle(g.s,g.p,'straw'),'away')
  g.walk(atBarn(118,-980))
  assert.equal(climb(g.h,false),false)
  g=g.reload()
  assert.ok(g.p.onLoft)
  g.walk(barnStops.loft.at)
  g.work('straw')
  assert.equal(g.feed().loftHay,1)
  assert.equal(g.feed().floorHay,2)
  const stock={hay:feedLimit-1,grain:feedLimit}
  assert.deepEqual(g.feed().stock,stock)
  assert.equal(g.p.feedCarry,'hay')
  assert.equal(climb(g.h,false),false)
  g.walk(loftLanding)
  assert.ok(climb(g.h,false))
  g.until(midway)
  g=g.reload()
  assert.ok(g.p.onLoft&&!g.p.active)
  assert.equal(g.p.feedCarry,'hay')
  assert.deepEqual(g.feed().stock,stock)
  assert.equal(g.feed().loftHay,1)
  assert.ok(climb(g.h,false))
  g.until(()=>!g.p.onLoft)
  assert.equal(barnOffset(g.p)[1],0)
  assert.equal(obstacle(g.s,g.p,'feed'),'away')
  g.walk(feedSpots.hay.at)
  assert.ok(!inBarn(g.p.x,g.p.y))
  g.work('feed')
  assert.equal(g.p.feedCarry,null)
  assert.equal(g.feed().hay,hayPortions)
  for(let remaining=hayPortions-1;remaining>=0;remaining--){
    g.until(()=>g.feed().hay<=remaining)
    assert.equal(g.feed().hay,remaining)
    if(remaining===hayPortions-1){
      const meal=g.feed()
      g=g.reload()
      assert.deepEqual(g.feed(),meal)
      assert.equal(obstacle(g.s,g.p,'feed'),'needstraw')
    }
  }
  g.until(()=>g.feed().hayTime===null)
  assert.deepEqual(g.feed().stock,stock)
})

test('把楼下两捆草逐个搬上阁楼，楼下不再凭空取到草，读档可从楼上取回',()=>{
  let g=game()
  g.enter()
  for(let i=0;i<2;i++){
    g.walk(barnStops.straw.at)
    g.work('straw')
    g.walk(barnStops.ladder.at)
    assert.ok(climb(g.h,true))
    g.until(()=>g.p.onLoft)
    g.walk(barnStops.loft.at)
    g.work('returnHay')
    assert.equal(g.feed().loftHay,3+i)
    g.walk(loftLanding)
    assert.ok(climb(g.h,false))
    g.until(()=>!g.p.onLoft)
  }
  g=g.reload()
  g.walk(barnStops.straw.at)
  assert.equal(obstacle(g.s,g.p,'straw'),'hayAbove')
  g.walk(barnStops.ladder.at)
  assert.ok(climb(g.h,true))
  g.until(()=>g.p.onLoft)
  g.walk(barnStops.loft.at)
  g.work('straw')
  assert.equal(g.feed().loftHay,3)
  assert.equal(g.feed().floorHay,0)
})

test('改点取消爬梯和舀谷，归还恢复库存，撒谷中断保留在手，实际撒下才开始啄食',()=>{
  let g=game()
  g.enter()
  const [x,y]=barnStops.entry.at
  g.h.go(barnStops.straw.at,()=>assert.fail('改点后仍去原草堆'))
  g.until(()=>Math.hypot(g.p.x-x,g.p.y-y)>20)
  g.walk(barnStops.ladder.at)
  assert.ok(climb(g.h,true,()=>assert.fail('已取消的登梯仍执行到达回调')))
  g.until(()=>barnOffset(g.p)[1]>50)
  g.walk(barnStops.grain.at)
  assert.ok(!g.p.onLoft)
  const full=g.feed(),cancelled=g.start('grain')
  g.until(()=>g.p.active?.started)
  g.walk(barnStops.entry.at)
  assert.equal(cancelled(),0)
  assert.deepEqual(g.feed(),full)
  g.walk(barnStops.grain.at)
  g.work('grain')
  g.work('returnGrain')
  assert.deepEqual(g.feed(),full)
  g.work('grain')
  g.walk(feedSpots.grain.at)
  const before=g.feed()
  assert.equal(before.held,'grain')
  assert.equal(before.grain,0)
  const scatter=g.start('scatter')
  g.until(()=>g.p.active?.started)
  g.h.stop()
  assert.equal(scatter(),0)
  g=g.reload()
  assert.equal(g.p.feedCarry,'grain')
  assert.deepEqual(g.feed(),before)
  g.work('scatter')
  assert.equal(g.feed().held,null)
  assert.equal(g.feed().grain,kernels.length)
  g.until(()=>g.feed().grain<kernels.length)
  assert.ok(g.feed().grain>0)
  g.until(()=>g.feed().grainTime===null)
  assert.equal(g.feed().grain,0)
  assert.deepEqual(g.feed().stock,{hay:feedLimit,grain:feedLimit-1})
})
