import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,decision,dawn} from '../src/core/estate.js'
import {advanceClock,sleepToNight} from '../src/core/bedtime-skip.js'
import {initLife,advanceLife,newMorning,catchUpLife} from '../src/core/daily-life.js'
import {syncPeople,restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {bedroomItems,bedroomHit,bedsideLampId} from '../src/core/bedroom-layout.js'
import {startSleep,wakePlayer,useStorage,needsPermission} from '../src/core/bedroom-life.js'
import {level} from '../src/core/room.js'

function home(){
  const w=newHousehold(2),s=estate(w)
  s.minute=1247
  initLife(s,w)
  decision(s,'refuse')
  syncPeople(s,w)
  return {w,s,p:w.player.person}
}
const visit=(w,id)=>moveZone(w.player,'hall',bedroomItems[id].at,0)
function reload(s,w){
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  return {s:saved.estate,w:restoreWorld(saved)}
}
function play(s,w,seconds){
  for(let i=0;i<seconds*8;i++){
    advanceClock(s,w.player.person,.125)
    advanceLife(s,w,.125)
    w.tick(.125)
  }
}
test('正篇首日、交谈前后、次日和多年后都按同一时速，只有主动小睡加快',()=>{
  const w=newHousehold(0),s=estate(w),p=w.player.person
  initLife(s,w)
  const ordinary=()=>{
    const before=s.minute,stats=s.people.zhou
    const expected=structuredClone(s)
    advance(expected,60)
    for(let i=0;i<320;i++)advanceClock(s,p,.125)
    assert.equal(s.minute,before+60)
    assert.equal(stats.energy,expected.people.zhou.energy)
    for(const k of ['full','water'])assert.ok(Math.abs(stats[k]-expected.people.zhou[k])<1e-8)
  }
  ordinary()
  assert.ok(decision(s,'refuse'))
  p.exchange={}
  ordinary()
  delete p.exchange
  ordinary()
  for(const day of [2,90,365,3650]){
    s.day=day
    ordinary()
  }
  visit(w,'ownBed')
  assert.equal(startSleep(s,w,'ownBed'),undefined)
  const start=s.minute
  play(s,w,15)
  assert.equal(s.minute,start+60)
  assert.ok(!p.bed)
  ordinary()
})
test('首日门铃与端汤可续接旧档，跳到晚上不会重放或重复消耗',()=>{
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const cook=w.people.mom.person
  for(let i=0;i<240;i++){
    play(s,w,.125)
    if(cook.serving==='table'&&cook.serveProgress>.2)break
  }
  const {life}=s,m=life.supper
  assert.ok(life.warned&&life.checked&&life.listenSeconds>0)
  assert.equal(m.service.phase,'table')
  assert.ok(cook.serveProgress>.2&&cook.serveProgress<1)
  const start=s.minute,stock=s.stock.food
  life.checkUntil=start+life.listenSeconds/18
  delete life.listenSeconds
  for(const key of ['since','until','blockedAt']){
    if(m.service[key]!=null)m.service[key]=start+(m.service[key]-m.serviceMinutes)/18
  }
  delete m.serviceMinutes
  const {s:loaded,w:world}=reload(s,w)
  assert.equal(loaded.minute,start)
  assert.ok(loaded.life.listenSeconds>0)
  const resumed=world.people.mom.person
  assert.equal(resumed.serving,cook.serving)
  assert.ok(Math.abs(resumed.serveProgress-cook.serveProgress)<1e-8)
  advanceLife(loaded,world,0)
  assert.ok(Math.abs(resumed.serveProgress-cook.serveProgress)<1e-8)
  play(loaded,world,20)
  const dish=loaded.life.supper
  assert.ok(dish.ready>start&&dish.ready<loaded.minute)
  assert.equal(loaded.life.listenSeconds,0)
  const before=loaded.minute
  advance(loaded,1200-before)
  catchUpLife(loaded,world,before)
  assert.equal(loaded.life.bodyMinute,1200)
  assert.equal(loaded.guest,'waiting')
  assert.equal(loaded.life.cues.filter(c=>c.type==='bell').length,1)
  assert.ok(dish.done&&dish.atSink>dish.ready)
  assert.equal(loaded.stock.food,stock)
})
test('pending guests allow a daytime nap and an evening rest without changing saved time or guest traits',()=>{
  const w=newHousehold(2),s=estate(w),p=w.player.person
  initLife(s,w)
  visit(w,'ownBed')
  const traits=structuredClone(s.people.gu.traits)
  assert.equal(startSleep(s,w,'ownBed'),undefined)
  assert.equal(sleepToNight(s,w),false)
  advance(s,61);advanceLife(s,w,.1)
  assert.ok(!p.bed)
  assert.equal(s.guest,'waiting')
  s.minute=1247
  const old=reload(s,w)
  assert.equal(old.s.minute,1247)
  assert.deepEqual(old.s.people.gu.traits,traits)
  assert.equal(startSleep(s,w,'ownBed'),undefined)
  assert.ok(sleepToNight(s,w))
  dawn(s);syncPeople(s,w);newMorning(s,w)
  assert.deepEqual([s.day,s.minute,s.guest,s.life.gate,w.people.gu.person.absent],[2,325,'leave',false,true])
  assert.deepEqual(s.people.gu.traits,traits)
  assert.ok(!p.bed)
})
test('bedroom targets have separate hits and reachable stands',()=>{
  for(const [id,{icon,at}] of Object.entries(bedroomItems)){
    assert.equal(bedroomHit(...icon.slice(2)),id)
    assert.ok(level.walkable(at),id)
  }
  assert.notEqual(bedsideLampId('family'),bedsideLampId('twin'))
})
test('only the parents bed needs permission, taking it changes no other bed until noticed',()=>{
  const {s,w,p}=home()
  assert.ok(needsPermission(w,'familyBed'))
  assert.ok(!needsPermission(w,'ownBed'))
  assert.equal(startSleep(s,w,'familyBed',true),'away')
  visit(w,'familyBed')
  assert.equal(startSleep(s,w,'familyBed'),'parents')
  assert.ok(!p.bed)
  p.cupId='cup1'
  assert.equal(startSleep(s,w,'familyBed',true),'hands')
  delete p.cupId
  assert.equal(startSleep(s,w,'familyBed',true),undefined)
  assert.deepEqual(s.life.bedrooms.plans,{})
  for(let i=0;i<160;i++){
    advance(s,.15);advanceLife(s,w,.08);w.tick(.08)
  }
  assert.deepEqual(s.life.bedrooms.plans,{})
  for(let i=0;i<2200&&Object.keys(s.life.bedrooms.sleepers).length<3;i++){
    advance(s,.15);advanceLife(s,w,.08);w.tick(.08)
  }
  const {plans,sleepers}=s.life.bedrooms
  assert.ok(plans.dad.saw&&plans.mom.saw)
  assert.deepEqual(new Set(Object.values(sleepers).map(b=>b.id)),new Set(['familyBed','ownBed','spareBed']))
  const loaded=reload(s,w)
  assert.deepEqual(loaded.w.all.filter(q=>q.bed).map(q=>q.bed.id),w.all.filter(q=>q.bed).map(q=>q.bed.id))
  wakePlayer(loaded.s,loaded.w)
  assert.equal(loaded.w.all.filter(q=>q.bed).length,2)
  newMorning(loaded.s,loaded.w)
  assert.ok(!loaded.w.all.some(q=>q.bed))
})
test('睡到天亮仍要亲自回房确认。换床的家人读档后从实际睡的床边起身',()=>{
  const {s,w,p}=home()
  visit(w,'familyBed')
  const before=[p.x,p.y]
  assert.ok(!sleepToNight(s,w))
  assert.equal(startSleep(s,w,'familyBed',true),undefined)
  const start=s.minute
  assert.ok(sleepToNight(s,w))
  assert.equal(s.minute,1439)
  const spots=new Map()
  for(const who of ['mom','dad']){
    const plan=s.life.bedrooms.plans[who],q=w.people[who].person
    assert.ok(plan.checked&&plan.saw)
    const seen=s.life.memories[who].filter(row=>row.text.includes('睡前回房'))
    assert.equal(seen.length,1)
    assert.ok(seen[0].minute>start)
    assert.ok(['ownBed','spareBed'].includes(q.bed.id))
    spots.set(who,[q.x,q.y,q.bed.id])
  }
  dawn(s);syncPeople(s,w);newMorning(s,w)
  assert.deepEqual([p.x,p.y],before)
  assert.ok(!p.bed)
  const loaded=reload(s,w)
  for(const [id,point] of spots){
    const q=loaded.w.people[id].person
    assert.deepEqual([q.x,q.y,q.bed.id],point)
    assert.equal(q.bedPose,1)
  }
  const {wake}=loaded.s.life.plan
  for(const id of [...spots.keys()].sort((a,b)=>wake[a]-wake[b])){
    loaded.s.minute=wake[id]-.1
    advanceLife(loaded.s,loaded.w,.05)
    const q=loaded.w.people[id].person
    assert.ok(q.bed)
    loaded.s.minute=wake[id]
    advanceLife(loaded.s,loaded.w,.05)
    assert.ok(!q.bed)
    assert.deepEqual([q.x,q.y],spots.get(id).slice(0,2))
  }
})
test('parents use both sides at bedtime when their own bed is free',()=>{
  const {s,w,p}=home()
  for(let i=0;i<2200&&w.all.filter(q=>q.bed).length<2;i++){
    advance(s,.15);advanceLife(s,w,.08);w.tick(.08)
  }
  assert.ok(!p.bed)
  const {plans,sleepers}=s.life.bedrooms
  assert.ok(!plans.dad.saw&&!plans.mom.saw)
  assert.equal(sleepers.dad.id,'familyBed')
  assert.equal(sleepers.mom.id,'familyBed')
  assert.notEqual(sleepers.dad.offset,sleepers.mom.offset)
})
test('short nap, early wake, room storage and old saves',()=>{
  const {s,w,p}=home()
  s.minute=700
  s.people[p.id].energy=40
  visit(w,'ownBed')
  assert.ok(useStorage(s.life,'familyCloset'))
  assert.equal(startSleep(s,w,'ownBed'),undefined)
  advance(s,35);advanceLife(s,w,.1)
  assert.ok(s.people[p.id].energy>40)
  const loaded=reload(s,w)
  assert.ok(loaded.s.life.bedrooms.open.familyCloset)
  assert.ok(wakePlayer(loaded.s,loaded.w))
  assert.ok(!wakePlayer(loaded.s,loaded.w))
  advance(s,26);advanceLife(s,w,.1)
  assert.ok(!p.bed)
  delete s.life.bedrooms
  assert.ok(!reload(s,w).w.player.person.bed)
})
