import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,decision} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {patrol} from '../src/core/rounds.js'
import {inspectionBearing} from '../src/core/inspection-bearing.js'
import {sites,moveZone,door,onEstate} from '../src/core/grounds.js'
import {depth} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'

const position=p=>onEstate(p.zone,p.x,feet(p))
function until(s,w,condition,seconds=65){
  const p=w.people.gu.person,dt=1/30
  for(let i=0;i<seconds/dt&&!condition();i++){
    const [x,y]=position(p)
    w.tick(dt)
    advanceLife(s,w,dt)
    const [u,v]=position(p)
    assert.ok(Math.hypot(u-x,(v-y)/depth)<12,'no jump across the threshold')
  }
  assert.ok(condition(),JSON.stringify([p.zone,p.x,p.y,p.goal,p.task]))
}
const home=p=>p.zone==='hall'&&!p.arriving&&!p.daily&&!p.walking
function admitted(){
  const w=newHousehold(0),s=estate(w),p=w.people.gu.person
  initLife(s,w)
  p.memory.state.asked.add('sign')
  assert.ok(w.admit()&&decision(s,'admit'))
  s.life.gate=false
  until(s,w,()=>home(p))
  moveZone(w.player,'yard',sites.barn.at,0)
  return {w,s,p,rounds:patrol(p)}
}

test('only an admitted guest can meet at an explicit timed location',()=>{
  const classic=newHousehold(0,true)
  const failed=[]
  const cancel=reason=>failed.push(reason)
  assert.equal(classic.meetAt('barn',assert.fail,cancel),false)
  const {w,p}=admitted()
  assert.equal(w.meetAt('indoor',assert.fail,cancel),false)
  assert.equal(w.meetAt('gate',assert.fail,cancel),false)
  p.private=true
  assert.equal(w.meetAt('barn',assert.fail,cancel),false)
  assert.deepEqual(failed,['left','left','left','left'])
  assert.ok(home(p))
})

test('the same resident walks through the door before a timed visit and resumes the routine',()=>{
  const {s,w,p,rounds}=admitted(),hero=w.player.person
  const memory=p.memory,minute=s.minute
  const job=w.people.gu.activity().job
  for(const site of ['barn','indoor']){
    if(site==='indoor')moveZone(w.player,'hall',sites.indoor.at,0)
    const stop=rounds.availableAt(site)
    assert.ok(stop)
    const before=rounds.completed
    let calls=0
    assert.ok(w.meetAt(site,()=>{
      calls++
      assert.equal(w.people.gu.person,p)
      assert.equal(p.memory,memory)
      assert.equal(p.zone,hero.zone)
      assert.ok(!p.walking&&!p.focus)
      const view=inspectionBearing(hero,p)
      assert.ok(view.visible&&view.distance>80&&view.distance<250)
      assert.equal(rounds.availableAt(site),stop)
      assert.equal(rounds.completed,before)
      rounds.enter(stop)
    },assert.fail))
    assert.equal(calls,0)
    assert.equal(w.meetAt(site,assert.fail,reason=>assert.equal(reason,'busy')),false)
    if(site==='barn'){
      until(s,w,()=>p.zone==='yard')
      assert.ok(Math.hypot(p.x-door.yard[0],p.y-door.yard[1])<12)
      assert.equal(calls,0)
    }
    until(s,w,()=>calls)
    assert.equal(rounds.completed,before+1)
    until(s,w,()=>home(p))
    assert.equal(w.people.gu.activity().job,job)
    assert.equal(calls,1)
    assert.equal(s.minute,minute)
  }
})

test('walking away cancels once, before any visit or clue is consumed',()=>{
  const {w,s,p,rounds}=admitted()
  const before=p.memory.snapshot(),cancelled=[]
  assert.ok(w.meetAt('barn',assert.fail,reason=>cancelled.push(reason)))
  until(s,w,()=>p.zone==='yard'&&p.x>1400)
  const [x,y]=sites.barn.at
  w.player.go([x+120,y+42])
  until(s,w,()=>home(p))
  assert.deepEqual(cancelled,['left'])
  assert.equal(rounds.completed,0)
  assert.deepEqual(p.memory.snapshot(),before)
})

test('occupancy across the threshold delays the crossing',()=>{
  const {w,s,p}=admitted()
  const resident=w.people.dad
  moveZone(resident,'yard',door.yard,0)
  resident.person.daily=true
  let arrived=false
  assert.ok(w.meetAt('barn',()=>{arrived=true},assert.fail))
  until(s,w,()=>!p.walking)
  assert.equal(p.zone,'hall')
  assert.deepEqual([p.x,p.y],door.hall)
  assert.ok(!arrived)
  resident.go([489,451])
  until(s,w,()=>arrived)
})

test('a checkpoint keeps the real position, drops callbacks and returns a visitor outside via the door',()=>{
  const {w,s,p}=admitted()
  let visits=0
  assert.ok(w.meetAt('barn',()=>{visits++},assert.fail))
  for(const wait of [()=>p.x>990,()=>p.zone==='yard'&&p.x>1400,()=>visits]){
    until(s,w,wait)
    const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{completed:visits})))
    const restored=restoreWorld(save),copy=restored.people.gu.person
    assert.deepEqual([copy.zone,copy.x,copy.y],[p.zone,p.x,p.y])
    assert.deepEqual(copy.memory.snapshot(),p.memory.snapshot())
    const count=visits
    until(save.estate,restored,()=>home(copy))
    assert.equal(visits,count)
    assert.ok(!copy.active&&!copy.focus)
  }
})
