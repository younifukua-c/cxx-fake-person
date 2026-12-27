import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,decision,advance} from '../src/core/estate.js'
import {initLife,newMorning,advanceLife,tableSeat} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {seats} from '../src/core/furniture.js'
import {standingPoint} from '../src/core/room.js'

function restSnapshot(){
  const w=newHousehold(2),s=estate(w)
  initLife(s,w)
  decision(s,'refuse')
  syncPeople(s,w)
  s.day=2
  s.minute=700
  newMorning(s,w)
  s.life.plan.meals=[]
  s.life.plan.washed.push('dad','mom')
  s.life.housekeeping={day:s.day,finished:[0],tools:{}}
  Object.assign(s.people.dad,{sleepiness:92,fatigue:5})
  Object.assign(s.people.mom,{sleepiness:3,fatigue:82})
  for(let i=0;i<250;i++)step(s,w)
  return JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
}

function step(s,w){
  advance(s,.15)
  advanceLife(s,w,.1)
  w.tick(.1)
}

test('相邻座位同时休息，读档首帧保持坐姿和原座位，不重复走回餐椅',()=>{
  const save=restSnapshot(),s=save.estate,w=restoreWorld(save)
  const {sleepiness}=s.people.dad,{fatigue}=s.people.mom
  for(let i=0;i<8;i++){
    for(const id of ['dad','mom']){
      const p=w.people[id].person,seat=tableSeat(s,p)
      assert.equal(p.seat,seat)
      assert.deepEqual([p.x,p.y],seats[seat].at)
      assert.equal(p.gait.seat,1)
      assert.equal(p.walking,false)
      assert.equal(p.dailyTarget,s.people[id].restIntent)
    }
    step(s,w)
  }
  assert.ok(s.people.dad.sleepiness<sleepiness&&s.people.mom.fatigue<fatigue)
})

test('缺少已坐下的记录或原座已换人，不凭休息意图抢占座位',()=>{
  const save=restSnapshot()
  save.activities.mom.seat=save.activities.dad.seat
  delete save.activities.dad.seat
  const w=restoreWorld(save)
  for(const id of ['dad','mom']){
    const p=w.people[id].person,{x,y}=save.activities[id]
    assert.ok(!p.seat)
    assert.deepEqual([p.x,p.y],standingPoint([x,y]))
  }
})
