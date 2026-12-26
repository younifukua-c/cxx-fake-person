import test from 'node:test'
import assert from 'node:assert/strict'
import {estate,decision,advance} from '../src/core/estate.js'
import {newHousehold} from '../src/core/household.js'
import {syncPeople} from '../src/core/checkpoint.js'
import {initLife,newMorning,advanceLife} from '../src/core/daily-life.js'
import {recentActivities,spareTime} from '../src/core/leisure.js'
import {missingGoods} from '../src/core/provisions.js'

function home(seed=4){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  decision(s,'admit')
  w.people.gu.person.memory.state.admitted=true
  s.day=2
  s.minute=325
  syncPeople(s,w)
  newMorning(s,w)
  return {s,w,p:w.people.dad.person}
}

test('walking, an occupied chair and reload do not manufacture completed work',()=>{
  const {s,w,p}=home()
  s.minute=610
  s.people[p.id].job='rest'
  spareTime(s,w,p,()=>false)
  assert.equal(recentActivities(s.life.plan,p.id),'')
  w.people.mom.person.seat='fireside'
  spareTime(s,w,p,()=>false)
  assert.equal(s.life.plan.leisure[p.id].task,null)
  assert.equal(recentActivities(s.life.plan,p.id),'')
  w.people.mom.person.seat=null
  s.minute+=150
  spareTime(s,w,p,()=>true)
  s.life.plan=JSON.parse(JSON.stringify(s.life.plan))
  assert.match(recentActivities(s.life.plan,p.id),/擦枪/)
  s.minute+=20
  spareTime(s,w,p,()=>true)
  assert.notEqual(s.life.plan.leisure[p.id].task.key,'clean')
})

test('seed 4 has one short maintenance break, no cancelled meals and bounded daily history',()=>{
  const {s,w,p}=home()
  let minutes=0,episodes=0,active=false
  while(s.minute<1220){
    advance(s,.3)
    advanceLife(s,w,.2)
    w.tick(.2)
    const cleaning=p.task==='clean'&&!p.walking
    if(cleaning)minutes+=.3
    if(cleaning&&!active)episodes++
    active=cleaning
  }
  assert.equal(episodes,1)
  assert.ok(minutes>=8&&minutes<=15,minutes)
  const log=s.life.plan.leisure[p.id]
  assert.ok(log.history.length<=12&&new Set(log.history.map(x=>x.key)).size>=3)
  assert.ok(s.life.plan.meals.every(m=>m.ate.includes(p.id)))
  s.day++
  s.minute=325
  newMorning(s,w)
  assert.equal(recentActivities(s.life.plan,p.id),'')
})

test('weather shortages report partial amounts, omit goods in stock and clear on replenishment',()=>{
  const s={stock:{wood:2,food:5}}
  assert.deepEqual(missingGoods(s,{wood:3,food:1,water:2}),{wood:1,water:2})
  assert.deepEqual(missingGoods(s,{wood:2,food:2}),{})
})
