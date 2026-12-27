import {test} from 'node:test'
import assert from 'node:assert/strict'
import {household} from '../src/core/household.js'
import {handoffBlock,handsUnavailable,holdExchange,pocketSearch,visiblePhone} from '../src/core/inspection-handoff.js'
import {inspectionBearing} from '../src/core/inspection-bearing.js'
import {gate,visitor} from '../src/core/grounds.js'
import {atBarn,yardPoint} from '../src/core/estate-layout.js'
import {ironEntry} from '../src/core/property-line.js'

const actor=([x,y],zone='hall')=>({x,y,zone,heading:0})
test('a slow search holds attention through the return and releases it without a fresh summons',()=>{
  const w=household(0),viewer=w.player.person,h=w.people.gu,guest=h.person
  guest.memory.state.asked.add('sign')
  assert.ok(w.admit())
  h.attend(viewer,12)
  for(let i=0;i<280;i++){
    w.tick(.1)
    holdExchange(viewer,guest)
    assert.equal(guest.focus,viewer)
  }
  assert.equal(handsUnavailable(guest)??false,false)
  assert.equal(handoffBlock(viewer,guest),undefined)
  for(let i=0;i<35;i++)w.tick(.1)
  holdExchange(viewer,guest)
  assert.notEqual(guest.focus,viewer)
})
test('a closed gate or porch permits sight but never a physical exchange',()=>{
  const w=household(0),viewer=w.player.person,guest=w.people.gu.person
  const before=guest.memory.snapshot()
  for(const [a,b] of [[viewer,guest],[actor(gate,'yard'),actor(visitor,'outside')]]){
    assert.equal(inspectionBearing(a,b).visible,true)
    assert.equal(handoffBlock(a,b),'reach')
  }
  assert.equal(visiblePhone(guest,'coat').topic,'screen')
  assert.equal(visiblePhone(guest,'pack'),undefined)
  assert.deepEqual(guest.memory.snapshot(),before)
  guest.memory.state.asked.add('sign')
  assert.ok(w.admit())
  assert.equal(handoffBlock(viewer,guest),undefined)
})

test('even on the same outdoor map a shut or moving door blocks an exchange',()=>{
  for(const [id,point] of [['barn',atBarn],['gate',(x,y)=>yardPoint(ironEntry,x,y)]]){
    const a=actor(point(0,-52),'yard'),b=actor(point(0,56),'yard')
    const sight=inspectionBearing(a,b)
    assert.ok(sight.visible)
    for(const amount of [0,.5,.9])assert.equal(handoffBlock(a,b,sight,{doors:{[id]:amount}}),'reach')
    assert.equal(handoffBlock(a,b,sight,{doors:{[id]:1}}),undefined)
  }
})

test('same-room exchange requires a clear reach and free hands on both sides',()=>{
  const a=actor([648,410]),b=actor([753,431])
  const blocked=inspectionBearing(a,b)
  assert.ok(blocked.visible&&blocked.distance<120)
  assert.equal(handoffBlock(a,b),'reach')
  const viewer=actor([990,687]),other=actor([1066,687])
  assert.equal(handoffBlock(viewer,other),undefined)
  assert.equal(handoffBlock(viewer,actor([1170,687])),'reach')
  for(const action of [{cupId:'cup-1'},{holding:true},{transfer:true},{rising:true}]){
    assert.equal(handoffBlock({...viewer,...action},other),'busyHands')
    assert.equal(handoffBlock(viewer,{...other,...action}),'busyHands')
  }
})

test('only a deliberate extraction from an open compartment records evidence',()=>{
  const w=household(0),guest=w.people.gu.person
  guest.memory.state.asked.add('sign')
  w.admit()
  const search=pocketSearch(guest,'pack',()=>!handoffBlock(w.player.person,guest))
  const before=guest.memory.snapshot()
  search.slide(.82)
  assert.equal(search.open(.5,.62),undefined)
  assert.equal(search.take(),undefined)
  search.slide(1)
  assert.equal(search.open(.22,.69),'empty')
  assert.equal(search.open(.5,.62),'takeOut')
  search.slide(.4)
  assert.equal(search.take(),undefined)
  search.slide(1)
  search.open(.5,.62)
  guest.zone='outside'
  assert.equal(search.take(),undefined)
  assert.deepEqual(guest.memory.snapshot(),before)
  delete guest.zone
  assert.equal(search.take().id,'patch')
  assert.match(guest.memory.say('bag').text,/林场/)
  assert.equal(search.take(),undefined)
  assert.equal(guest.memory.mayAsk('screen'),false)
})

test('parents use their own contents and never inherit the ranger’s pack',()=>{
  const w=household(0)
  for(const [id,x,y,item] of [['dad',.34,.69,'key'],['mom',.5,.55,'sprig']]){
    const person=w.people[id].person
    assert.equal(pocketSearch(person,'pack',()=>true),undefined)
    assert.equal(visiblePhone(person,'coat'),undefined)
    const search=pocketSearch(person,'coat',()=>true)
    assert.equal(search.zip,1)
    assert.equal(search.open(x,y),'takeOut')
    assert.equal(search.take().id,item)
  }
})
