import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,ring,advanceLife} from '../src/core/daily-life.js'
import {atEar,listening} from '../src/core/hearing.js'
import {gate,sites} from '../src/core/grounds.js'
import {sound} from '../src/core/recollections.js'
import {perception} from '../src/core/senses.js'

function start(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const track=listening(s.life)
  const me=w.player.person,mom=w.people.mom.person
  const collect=now=>track.collect(s,me,w.all,now)
  return {s,w,track,me,mom,collect}
}
test('mother at the cutting board hears the gate, even facing away from it',()=>{
  const {s,w,mom,me,collect}=start()
  ring(s,w)
  assert.ok(s.life.cues[0].heard.includes(mom.id))
  assert.ok(s.life.memories.mom.some(e=>e.kind==='heard'&&e.text.includes('摇铃')&&!e.about))
  me.heading=me.gaze=1.45
  assert.equal(perception(me,mom,true),0)
  const snapshot=JSON.stringify(s.life)
  for(let i=0;i<100;i++){
    const signals=collect(i*.25)
    const bell=signals.find(e=>e.type==='bell'),kitchen=signals.find(e=>e.type==='cut')
    assert.ok(bell.level>kitchen.level&&bell.period<kitchen.period)
    assert.ok(bell.pan>0&&kitchen.pan<0)
    assert.equal(kitchen.text,undefined)
  }
  assert.equal(JSON.stringify(s.life),snapshot)
  const hasBell=()=>collect(26).some(e=>e.type==='bell')
  s.life.answered=true
  assert.ok(!hasBell())
  s.life.answered=false
  Object.assign(me,{zone:'yard',x:gate[0],y:gate[1]})
  assert.ok(!hasBell())
})
test('audibility, direction, dampening and urgency use the listener, not the camera',()=>{
  const ear={x:1300,y:838,zone:'hall',nature:{hearing:50}}
  const here={...ear,x:1340},farther={...ear,x:1780}
  const faint=atEar(ear,farther,'clean'),near=atEar(ear,here,'clean')
  const loud=atEar(ear,here,'bell'),behindWall=atEar(ear,{x:316,y:400,zone:'yard'},'clean')
  assert.ok(loud.level>near.level&&near.level>faint.level)
  assert.ok(near.period===faint.period&&loud.period<near.period)
  assert.ok(behindWall.muffled&&behindWall.level<near.level)
  assert.equal(near.pan,behindWall.pan)
  assert.ok(atEar(ear,{...here,x:1130},'clean').pan<0)
  ear.nature.hearing=0
  assert.equal(atEar(ear,farther,'clean'),undefined)
  ear.nature.hearing=100
  assert.ok(atEar(ear,farther,'clean').level>faint.level)
  assert.equal(atEar(ear,{...here,x:3400},'clean'),undefined)
})
test('foot strikes, quiet cleaning and a change of task follow the live routine',()=>{
  const {s,w,track,collect}=start()
  const kinds=new Set()
  for(let i=0;i<550;i++){
    s.minute+=.1/18
    advanceLife(s,w,.1)
    w.tick(.1,track.footfall,track.footfall)
    const signals=collect(i*.1)
    for(const signal of signals)kinds.add(signal.type)
    if(signals.some(e=>e.type==='clean'))assert.equal(w.people.dad.person.task,'clean')
  }
  for(const task of ['steps','cut','stir','serve','clean'])assert.ok(kinds.has(task),task)
  assert.ok(!collect(56).some(e=>e.type==='clean'||e.type==='steps'))
})
test('water is local to the fixture and old one-off cues do not replay',()=>{
  const {s,w,me,mom,collect}=start()
  const [x,y]=sites.indoor.at
  Object.assign(mom,{private:true,x,y})
  const active={id:mom.id,mode:'wash',started:s.minute,until:s.minute+1}
  s.life.plan.indoor=active
  const water=collect(0)
  assert.ok(water.some(e=>e.type==='tap'&&!e.own&&e.x===x&&e.y===y))
  assert.ok(!water.some(e=>e.type==='cut'))
  s.life.plan.indoor=null
  sound(s,w,'flush',{x,y,zone:'hall'},'冲水声',mom.id)
  const flushed=collect(1)
  assert.ok(!flushed.some(e=>e.type==='tap'))
  assert.equal(flushed.filter(e=>e.type==='flush').length,1)
  assert.ok(!listening(s.life).collect(s,me,w.all,1).some(e=>e.type==='flush'))
  assert.ok(!collect(7).some(e=>e.type==='flush'))
})
