import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,decision} from '../src/core/estate.js'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {initLife,advanceLife,newMorning,dayPlan,requestWash,takeMeal,ring,hurry,catchUpLife} from '../src/core/daily-life.js'
import {applyNature,buildNature,runCost} from '../src/core/nature.js'
import {agree,agreement,demonstrate,updateSigns,witness,sceneFact,audible} from '../src/core/recollections.js'
import {affinity,smallTalk,stepTalk,endTalk,overhear,invitation,inviteNeighbor} from '../src/core/small-talk.js'
import {moveZone,door} from '../src/core/grounds.js'
import {perception} from '../src/core/senses.js'
import {canReadStats} from '../src/core/skills.js'
import {profiles} from '../src/core/catalog.js'

function game(seed=0){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  const [me,dad,mom,gu]=w.all
  return {s,w,me,dad,mom,gu}
}
function save(s,w){
  return JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
}
function stand(w){
  for(const [i,p] of w.all.slice(0,3).entries()){
    p.daily=true
    moveZone(w.people[p.id],'hall',[[935,652],[1018,652],[1104,650]][i],i?Math.PI:0)
  }
}
test('training offsets age, tuning is private to this save and does not reroll a character',()=>{
  const {s,w,dad,gu}=game(51)
  const original=w.all.map(p=>[p.profileId,p.traits,p.phoneHand])
  const old=buildNature(profiles.father,{career:'none'})
  const young=buildNature(profiles.father,{age:22,career:'none'})
  assert.ok(old.strength<young.strength&&old.pace<young.pace&&old.warmth>young.warmth)
  assert.ok(dad.nature.strength>young.strength&&dad.nature.hearing>young.hearing)
  assert.ok(s.people.dad.armed)
  s.people.dad.tuning={age:71,skills:{firearms:0},hearing:12}
  applyNature(dad,s.people.dad)
  assert.ok(!s.people.dad.armed&&!dad.can('clean'))
  assert.equal(profiles.father.identity.age,64)
  const restored=restoreWorld(save(s,w))
  assert.deepEqual(restored.all.map(p=>[p.profileId,p.traits,p.phoneHand]),original)
  assert.deepEqual(restored.people.dad.person.nature,dad.nature)
  assert.equal(restored.people.gu.person.zone,gu.zone)
  assert.ok(original.every(([,traits])=>!traits.length))
})
test('洞察只检查主角的实际能力，调试开关不随人物存档传播',()=>{
  const {w,s,me,dad}=game()
  assert.equal(canReadStats(me),false)
  s.people.dad.tuning={skills:{insight:1}}
  applyNature(dad,s.people.dad)
  assert.equal(canReadStats(w.player.person),false)
  s.people[me.id].tuning={skills:{insight:1}}
  applyNature(me,s.people[me.id])
  assert.equal(canReadStats(restoreWorld(save(s,w)).player.person),true)
  s.people[me.id].tuning.skills.insight=0
  applyNature(me,s.people[me.id])
  assert.equal(canReadStats(me),false)
})
test('sight, hearing and stamina have real limits',()=>{
  const {w,s,me}=game()
  ring(s,w)
  const bell=s.life.cues[0]
  assert.equal(s.life.guard,'dad')
  assert.ok(audible(me,bell)>0)
  me.heading=0
  const edge={x:me.x+260,y:me.y+260}
  const base=perception(me,edge,true)
  me.nature.field=100
  assert.ok(perception(me,edge,true)>base)
  assert.equal(perception(me,{x:me.x-455,y:me.y},true),0)
  w.player.go(door.hall)
  s.people.zhou.energy=1
  assert.equal(hurry(s,me),false)
  s.people.zhou.energy=40
  assert.equal(hurry(s,me),true)
  assert.equal(s.people.zhou.energy,40)
  assert.equal(hurry(s,me),false)
  w.tick(.08)
  advanceLife(s,w,.08)
  assert.ok(s.people.zhou.energy<40&&s.people.zhou.energy>40-runCost(me))
})
test('an in-person agreement needs the right performer, a visible gesture and an actual match',()=>{
  const {s,w,me,dad}=game()
  stand(w)
  assert.ok(agree(s,me,dad,dad,'nod'))
  assert.ok(!demonstrate(s,w,me,dad,'nod'))
  function perform(sign,hide=false){
    assert.ok(demonstrate(s,w,dad,me,sign))
    me.private=hide
    for(let i=0;i<18;i++)updateSigns(s,w,.1)
    me.private=false
    return agreement(s,me,dad).status
  }
  assert.equal(perform('nod',true),'missed')
  assert.equal(perform('bow'),'different')
  assert.equal(perform('nod'),'passed')
  assert.ok(!demonstrate(s,w,dad,me,'nod'))
  assert.ok(agree(s,me,dad,me,'turn'))
  assert.ok(demonstrate(s,w,me,dad,'turn'))
  updateSigns(s,w,1.7)
  assert.equal(agreement(s,me,dad).status,'passed')
})
test('idle conversation alternates voices, does not repeat, and never discloses distant dialogue',()=>{
  const {w,s,dad,mom,me}=game()
  stand(w)
  moveZone(w.player,'hall',[512,536],0)
  assert.equal(overhear(me,dad),false)
  const before=affinity(s,dad,mom)
  assert.ok(smallTalk(s,w,dad,mom))
  stepTalk(s,w,1)
  assert.ok(s.life.memories.mom[0].text.includes('主动找我'))
  assert.equal(s.life.memories.zhou,undefined)
  endTalk(w,dad)
  assert.equal(before,affinity(s,dad,mom))
  const topics=new Set()
  for(let i=0;i<8;i++){
    assert.ok(smallTalk(s,w,dad,mom))
    assert.ok(!smallTalk(s,w,dad,mom))
    topics.add(dad.exchange.i)
    stepTalk(s,w,1);stepTalk(s,w,3);stepTalk(s,w,3)
  }
  assert.equal(topics.size,8)
  assert.ok(affinity(s,dad,mom)>before)
  assert.equal(affinity(s,dad,mom),affinity(s,mom,dad))
  assert.equal(s.life.memories.zhou,undefined)
  assert.ok(s.life.memories.dad[0].text.includes('回答我'))
  stand(w)
  assert.ok(witness(me,dad))
  assert.ok(overhear(me,dad))
  assert.ok(smallTalk(s,w,dad,mom))
  stepTalk(s,w,1)
  assert.equal(s.life.memories.zhou[0].kind,'heard')
  moveZone(w.player,'yard',door.yard,0)
  sceneFact(s,w,dad,'去了水池。')
  assert.equal(s.life.memories.zhou.length,1)
  const snap=save(s,w)
  const restored=restoreWorld(snap)
  assert.equal(restored.player.person.zone,'yard')
  assert.equal(affinity(snap.estate,dad,mom),affinity(s,dad,mom))
  assert.ok(!restored.people.dad.person.exchange)
})

test('a nearby voice behind the listener is audible but does not identify the speaker',()=>{
  const {s,w,dad,mom,me}=game()
  stand(w)
  me.heading=Math.PI
  assert.equal(witness(me,dad),false)
  assert.ok(smallTalk(s,w,dad,mom))
  stepTalk(s,w,1)
  const entry=s.life.memories.zhou[0]
  assert.equal(entry.about,null)
  assert.match(entry.text,/听到有人说/)
  me.gaze=0
  assert.ok(witness(me,dad))
})

test('an invitation is optional, local, and cannot repeatedly call the player over',()=>{
  const {w,s,dad,me}=game()
  decision(s,'refuse')
  stand(w)
  dad.task='watch'
  inviteNeighbor(s,w,3.3)
  assert.ok(invitation(s,w))
  assert.equal(me.focus,null)
  inviteNeighbor(s,w,8)
  assert.equal(invitation(s,w),null)
  inviteNeighbor(s,w,8)
  assert.equal(invitation(s,w),null)
})
test('the house keeps running during a trip, without making absent people witnesses',()=>{
  const {w,s}=game()
  decision(s,'refuse')
  syncPeople(s,w)
  s.day=2
  newMorning(s,w)
  s.minute=610
  catchUpLife(s,w,325,{crew:['zhou'],amount:{food:1}})
  assert.equal(s.minute,610)
  assert.ok(s.life.memories.zhou.every(entry=>entry.kind==='self'))
  assert.ok(s.life.plan.meals[0].ate.includes('mom'))
  assert.ok(!s.life.plan.meals[0].ate.includes('zhou'))
  assert.ok(!w.player.person.absent)
  catchUpLife(s,w,610)
  assert.equal(s.life.plan.meals[0].ate.length,2)
})
test('five complete mornings and meal cycles with exclusive facilities, visits, and one daily ration per diner',()=>{
  let visits=0,helped=0
  for(const seed of [0,1,2,3,4]){
    const {s,w,me}=game(seed)
    decision(s,'admit')
    w.people.gu.person.memory.state.admitted=true
    s.day=2;s.minute=325
    syncPeople(s,w)
    newMorning(s,w)
    const plan=s.life.plan
    assert.deepEqual(plan,dayPlan(s,w))
    assert.ok(plan.wake.dad>=330&&plan.wake.dad<=378)
    const stock=s.stock.food
    const sat=new Set()
    const dinner=plan.meals.at(-1)
    // A late dinner still has its full cleanup window. Keep the original
    // cutoff for a dinner that never starts, so a stalled cook cannot hang.
    while(s.minute<1220||(!dinner.cleaned&&dinner.ready!=null&&s.minute<dinner.ready+102)){
      advance(s,.3);advanceLife(s,w,.2);w.tick(.2)
      for(const p of w.all)if(p.task==='eat'&&p.seat?.startsWith('dining-')&&p.gait?.seat>.9)sat.add(p.id)
      if(plan.using){
        assert.ok(!plan.queue.includes(plan.using.id))
        assert.ok(w.people[plan.using.id].person.private)
        assert.ok(!requestWash(s,plan.using.id))
      }
    }
    assert.deepEqual([...plan.washed].sort(),['dad','gu','mom'],'wash queue '+seed)
    assert.deepEqual([...sat].sort(),['dad','gu','mom'],'dining seats '+seed)
    assert.equal(s.stock.food,stock-3)
    assert.ok(!takeMeal(s,w,me,plan.meals[0]))
    for(const meal of plan.meals){
      assert.ok(meal.minutes>=40&&meal.minutes<=120)
      assert.ok(meal.ready-meal.began>=meal.minutes)
      assert.deepEqual([...meal.ate].sort(),['dad','gu','mom'],seed+' '+meal.name)
      assert.ok(meal.cleaned)
      if(meal.helped)helped++
    }
    visits+=Object.keys(plan.visits).length
  }
  assert.ok(visits&&helped&&helped<15)
})
