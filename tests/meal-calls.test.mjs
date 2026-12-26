import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,decision} from '../src/core/estate.js'
import {initLife,newMorning,advanceLife} from '../src/core/daily-life.js'
import {watchPot,relayMeal,announceMeal,answerMeal,headsToMeal} from '../src/core/meal-calls.js'
import {restoreWorld,syncPeople,checkpoint} from '../src/core/checkpoint.js'
import {listening} from '../src/core/hearing.js'
import {moveZone,gate} from '../src/core/grounds.js'

function setup(seed=2){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  decision(s,'admit')
  w.people.gu.person.memory.state.admitted=true
  s.day=2
  s.minute=325
  syncPeople(s,w)
  newMorning(s,w)
  return {s,w,m:s.life.plan.meals[0]}
}
function until({s,w},done){
  const limit=s.minute+315
  while(!done()&&s.minute<limit){
    advance(s,.3)
    advanceLife(s,w,.2)
    w.tick(.2)
  }
  assert.ok(done(),'household routine stalled')
}
function reload({s,w}){
  const snapshot=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  return {s:snapshot.estate,w:restoreWorld(snapshot),m:snapshot.estate.life.plan.meals[0]}
}

test('the cook warns, delegates and keeps serving while the other resident walks and calls once',()=>{
  const g=setup(),{w,s,m}=g
  const initial=w.all.map(p=>[p.profileId,p.traits,p.phoneHand])
  until(g,()=>m.calls?.soon)
  assert.equal(m.ready,undefined)
  assert.ok(m.calls.soon.heard.includes('zhou'))
  assert.ok(!s.life.cues.some(c=>c.type==='meal'))
  assert.equal(w.player.person.walking,false)
  until(g,()=>m.calls?.helper?.accepted)
  const helper=w.people[m.calls.helper.id].person
  assert.notEqual(helper.id,m.cook)
  assert.notEqual(helper,w.player.person)
  const start=[helper.x,helper.y]
  until(g,()=>m.ready)
  assert.equal(m.lift.who,m.cook)
  assert.equal(m.calls.ready.from,helper.id)
  assert.ok(Math.hypot(helper.x-start[0],helper.y-start[1])>80)
  const [event]=s.life.cues.filter(c=>c.type==='meal')
  assert.equal(event.at,m.ready)
  assert.equal(event.source,helper.id)
  assert.equal(event.zone,helper.zone)
  assert.ok(Math.hypot(event.x-helper.x,event.y-helper.y)<40)
  until(g,()=>m.cleaned)
  assert.deepEqual([...m.ate].sort(),['dad','gu','mom'])
  assert.equal(s.life.cues.filter(c=>c.type==='meal').length,1)
  assert.deepEqual(w.all.map(p=>[p.profileId,p.traits,p.phoneHand]),initial)
})

test('only a listener already coming to this meal can accept the errand mid-walk',()=>{
  const {s,w,m}=setup()
  const [,dad,cook,guest]=w.all
  s.people[cook.id].full=24
  moveZone(w.people.mom,'hall',[694,217],0)
  moveZone(w.people.dad,'hall',[766,235],0)
  moveZone(w.people.gu,'hall',[825,210],0)
  Object.assign(dad,{walking:true,dailyTarget:'door-yard'})
  m.calls={near:{},waiting:dad.id}
  m.began=s.minute-m.minutes
  const available=[dad,cook]
  const ask=()=>watchPot(s,w,m,cook,[dad,cook,guest],available)
  ask()
  assert.ok(!m.calls.helper)
  dad.dailyTarget='wait-'+m.name
  ask()
  assert.equal(m.calls.helper.id,dad.id)
})

test('a hungry cook can hand off the call, with a fallback if the helper gets busy',()=>{
  const {s,w,m}=setup(0)
  const [player,dad,cook,guest]=w.all
  s.people[cook.id].full=24
  moveZone(w.people.mom,'hall',[694,217],0)
  moveZone(w.people.dad,'hall',[766,235],0)
  moveZone(w.people.gu,'hall',[1195,715],0)
  m.began=s.minute-m.minutes
  m.cook=cook.id
  const free=[dad,cook,guest]
  watchPot(s,w,m,cook,w.all,free)
  assert.equal(m.calls.helper.id,dad.id)
  assert.match(s.life.cues.at(-1).text,/饿|先吃/)
  dad.focus=player
  assert.equal(relayMeal(s,w,m,cook,free,()=>assert.fail('do not interrupt a conversation')),undefined)
  m.ready=s.minute+=15
  announceMeal(s,w,m,cook,w.all,free)
  announceMeal(s,w,m,cook,w.all,free)
  assert.equal(m.calls.ready.from,cook.id)
  assert.equal(s.life.cues.filter(c=>c.type==='meal').length,1)
  assert.equal(dad.focus,player)
})

test('privacy, absence and distance limit invitations, missed calls do not trigger instant travel',()=>{
  const {s,w,m}=setup()
  const [me,dad,cook,guest]=w.all
  moveZone(w.people.mom,'hall',[694,217],Math.PI)
  moveZone(w.people.zhou,'yard',gate,0)
  moveZone(w.people.gu,'hall',[766,235],0)
  dad.absent=true
  guest.private=true
  m.began=s.minute-m.minutes+8
  const free=[cook]
  watchPot(s,w,m,cook,w.all,free)
  assert.equal(s.life.cues.length,0)
  guest.private=false
  moveZone(w.people.gu,'yard',gate,0)
  guest.nature.hearing=0
  moveZone(w.people.zhou,'hall',[766,235],0)
  watchPot(s,w,m,cook,w.all,free)
  assert.deepEqual(m.calls.soon.heard.sort(),[cook.id,me.id].sort())
  m.ready=s.minute+=11
  announceMeal(s,w,m,cook,w.all,free)
  assert.ok(!m.calls.ready.heard.includes(guest.id))
  assert.equal(headsToMeal(s,m,guest),false)
  assert.equal((s.life.memories[guest.id]||[]).length,0)
  assert.equal((s.life.memories[dad.id]||[]).length,0)
  s.minute+=30
  assert.equal(headsToMeal(s,m,guest),true)
})

test('saving in the middle of an errand preserves the request and never replays old cues',()=>{
  const g=setup()
  until(g,()=>g.m.calls?.helper?.accepted)
  const restored=reload(g),{m,s,w}=restored
  const track=listening(s.life)
  assert.ok(!track.collect(s,w.player.person,w.all,0).some(e=>e.type==='call'))
  const before=s.life.cues.filter(c=>c.type==='call').length
  until(restored,()=>m.ready)
  assert.equal(m.calls.ready.from,m.calls.helper.id)
  assert.equal(s.life.cues.filter(c=>c.type==='call').length,before)
  const after=reload(restored)
  until(after,()=>after.m.cleaned)
  assert.equal(after.s.life.cues.filter(c=>c.type==='meal').length,1)
  assert.equal(after.m.ate.length,3)
})

test('no call to an empty house and no response from a sleeping or occupied listener',()=>{
  const {s,w,m}=setup(0)
  const [me,dad,cook,guest]=w.all
  me.absent=true
  guest.absent=true
  dad.private=true
  announceMeal(s,w,m,cook,w.all,[cook])
  assert.equal(s.life.cues.length,0)
  dad.private=false
  dad.focus=cook
  const second=s.life.plan.meals[1]
  announceMeal(s,w,second,cook,w.all,[cook,dad])
  assert.ok(second.calls.ready.heard.includes(dad.id))
  s.minute+=6
  answerMeal(s,w,second,[cook,dad])
  assert.equal(s.life.cues.length,1)
})
