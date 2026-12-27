import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,ring,advanceLife} from '../src/core/daily-life.js'
import {atEar,listening} from '../src/core/hearing.js'
import {gate,sites} from '../src/core/grounds.js'
import {bathroom} from '../src/core/wash-layout.js'
import {sound} from '../src/core/recollections.js'
import {perception} from '../src/core/senses.js'
import {stepMix} from '../src/household-audio.js'
import {householdMark,workRhythm} from '../src/ui/household-marks.js'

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
  ring(s,w)
  assert.equal(s.life.cues.filter(e=>e.type==='bell').length,1)
  const snapshot=JSON.stringify(s.life)
  for(let i=0;i<16;i++){
    const signals=collect(i*.25)
    const bell=signals.find(e=>e.type==='bell'),kitchen=signals.find(e=>e.type==='cut')
    assert.ok(bell.level>kitchen.level&&bell.period<kitchen.period)
    assert.ok(bell.pan>0&&kitchen.pan<0)
    assert.equal(kitchen.text,undefined)
  }
  assert.equal(JSON.stringify(s.life),snapshot)
  assert.equal(listening(s.life).collect(s,me,w.all,0).some(e=>e.type==='bell'),false)
  for(const time of [4.5,11,22,90])assert.equal(collect(time).some(e=>e.type==='bell'),false)
  Object.assign(me,{zone:'yard',x:gate[0],y:gate[1]})
  assert.equal(collect(100).some(e=>e.type==='bell'),false)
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
  const [x,y]=bathroom.basin.origin
  Object.assign(me,{x:1214,y:526,zone:'hall'})
  Object.assign(mom,{private:true,x,y})
  const active={id:mom.id,mode:'wash',started:s.minute,until:s.minute+1}
  s.life.plan.indoor=active
  const water=collect(0)
  assert.ok(water.some(e=>e.type==='tap'&&!e.own&&e.x===x&&e.y===y))
  assert.ok(!water.some(e=>e.type==='cut'))
  active.mode='full'
  const [tx,ty]=bathroom.tub.origin
  assert.ok(collect(.5).some(e=>e.type==='tap'&&e.x===tx&&e.y===ty))
  s.life.plan.indoor=null
  sound(s,w,'flush',{x,y,zone:'hall'},'冲水声',mom.id)
  const flushed=collect(1)
  assert.ok(!flushed.some(e=>e.type==='tap'))
  assert.equal(flushed.filter(e=>e.type==='flush').length,1)
  assert.ok(!listening(s.life).collect(s,me,w.all,1).some(e=>e.type==='flush'))
  assert.ok(!collect(7).some(e=>e.type==='flush'))
})

test('a familiar cook can be recognised by rhythm without revealing an identity',()=>{
  const {me,mom,collect,s}=start()
  const hear=()=>collect(0).find(e=>e.type==='cut')
  Object.assign(me,{x:mom.x+1100,y:mom.y,nature:{...me.nature,hearing:50}})
  const before=JSON.stringify(s.life.memories)
  const familiar=hear()
  assert.equal(familiar.recognised,'cut')
  assert.ok(familiar.proximity<.13)
  // Same hearing, room, activity and distance. Only the family connection differs.
  me.nature.ties={}
  mom.nature.ties={}
  assert.equal(hear().recognised,'unknown')
  assert.equal(hear().level,familiar.level)
  s.life.bonds={'mom/zhou':{value:58}}
  assert.equal(hear().recognised,'cut')
  s.life.bonds={}
  assert.equal(hear().recognised,'unknown')
  me.x=mom.x+100
  assert.equal(hear().recognised,'cut')
  me.x=mom.x+1600
  assert.equal(hear(),undefined)
  assert.equal(JSON.stringify(s.life.memories),before)
})

test('the one-night scene uses the same kitchen and family cues without a campaign',()=>{
  const world=newHousehold(0)
  const heard=listening().collect(null,world.player.person,world.all,0)
  assert.ok(heard.some(s=>s.recognised==='cut'))
  assert.ok(!heard.some(s=>s.recognised==='clean'))
  Object.assign(world.player.person,{x:800,y:560})
  assert.ok(listening().collect(null,world.player.person,world.all,0).some(s=>s.recognised==='clean'))
})

test('steps follow the contacting sole, with individual weight, range and music priority',()=>{
  const ear={id:'ear',x:0,y:0,zone:'hall',nature:{hearing:50}}
  function step(tread,x,extra={}){
    const p={id:'walker',zone:'hall',nature:{tread},gait:{next:1,legs:[{x,y:0,yaw:1.2},{x:150,y:30,yaw:.3}]},...extra}
    const track=listening()
    const sample=t=>track.collect(null,ear,[p],t)
    track.footfall(p)
    p.gait.legs[0].x=0
    const [signal]=sample(0)
    if(!signal)return
    assert.equal(signal.x,x)
    assert.equal(signal.foot,0)
    assert.equal(signal.yaw,1.2)
    assert.equal(signal.age,0)
    p.gait.next=0
    track.footfall(p)
    assert.deepEqual(sample(.22).map(v=>[v.foot,v.latest]),[[0,false],[1,true]])
    assert.equal(sample(1).length,0)
    return stepMix(signal)
  }
  const heavy=step(88,80),light=step(15,80),distant=step(88,620)
  assert.ok(heavy.gain>light.gain&&heavy.rate<light.rate&&heavy.bass>light.bass)
  assert.ok(heavy.gain>distant.gain&&heavy.cutoff>distant.cutoff&&heavy.focus>distant.focus)
  assert.ok(step(88,80,{task:'carry'}).gain<heavy.gain)
  assert.ok(step(88,80,{running:true}).gain>heavy.gain)
  assert.equal(step(15,820),undefined)
  assert.ok(step(88,820))
  assert.equal(step(88,80,{private:true}),undefined)
})

test('domestic sounds keep distinct pictures and the real pauses between strokes',()=>{
  const kinds=['cut','dishes','stir','serve','eat','clean','rummage','tap','flush','meal','call']
  const pictures=kinds.map(householdMark)
  assert.equal(new Set(pictures).size,kinds.length)
  assert.ok(pictures.every(s=>s.includes('<svg')&&!s.includes('echo')))
  assert.equal(householdMark('unknown'),undefined)
  assert.ok(workRhythm('cut',.32)[0]>.6)
  assert.deepEqual(workRhythm('cut',.40),[0,1])
  assert.deepEqual(workRhythm('cut',1.70),[0,0])
  assert.deepEqual(workRhythm('cut',2.18),[0,1])
  assert.deepEqual(workRhythm('cut',-1),[0,0])
})
