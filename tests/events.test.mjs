import {test} from 'node:test'
import assert from 'node:assert/strict'
import {household} from '../src/core/household.js'
import {reaction,deck} from '../src/core/events.js'

function run({interrupt=false,player=false,seed=0}={}){
  const h=household(seed)
  const dad=h.people.dad
  const events=[]
  let called=false
  for(let i=0;i<385;i++){
    h.tick(.1)
    const event=h.events.tick(.1,true)
    if(event)events.push(event)
    if(!called&&interrupt&&dad.person.reactionLabel){
      called=true
      dad.attend(h.player.person,5)
    }
    if(player&&i===200)h.events.apply({add:['latched']},'zhou')
  }
  return {h,events}
}
test('same night, an interruption changes the outcome, personal intervention restores it',()=>{
  const safe=run(),unsafe=run({interrupt:true}),rescued=run({interrupt:true,player:true})
  assert.deepEqual(safe.events.map(e=>e.id),['steps','rattle'])
  assert.deepEqual(unsafe.events.map(e=>e.id),['steps','draft'])
  assert.deepEqual(rescued.events.map(e=>e.id),['steps','rattle'])
  assert.equal(safe.h.events.facts.has('printsInside'),false)
  assert.equal(unsafe.h.events.facts.has('printsInside'),true)
  assert.equal(unsafe.h.people.dad.person.focus,null)
  for(const slot of ['gu','dad','mom']){
    assert.equal(household(0).people[slot].person.memory.say('steps'),undefined)
    assert.ok(unsafe.h.people[slot].person.memory.say('steps').text)
  }
})

test('the event trace reproduces both the interrupting agent and the blocked follow-up',()=>{
  const replay=()=>run({interrupt:true}).h.events.log
  const trace=replay()
  assert.deepEqual(trace,replay())
  assert.ok(trace.some(e=>e.action==='watch'&&e.who==='dad'&&e.reason==='conversation'))
  assert.ok(trace.some(e=>e.blocked==='rattle'&&!e.facts.includes('latched')))
  const completed=run().h.events.log
  assert.ok(completed.some(e=>e.action==='watch'&&e.reason==='completed'))
  assert.ok(completed.some(e=>e.blocked==='draft'))
})
test('a carried bowl, a reserved target or a different temperament changes eligible responses',()=>{
  const p=household(0).people.dad.person
  const event=deck.events.steps
  const pick=(person,roll,occupied=[])=>reaction(person,event,roll,new Set(),new Set(occupied)).action
  assert.equal(pick(p,0),'watch')
  assert.notEqual(pick({...p,task:'carry'},0),'watch')
  const latch=event.reactions.find(r=>r.action==='watch').at
  assert.notEqual(pick(p,0,[String(latch)]),'watch')
  const profile=structuredClone(p.profile)
  profile.personality.drives={protect:0,caution:1,focus:0}
  assert.notEqual(pick({...p,profile},.45),pick(p,.45))
  assert.equal(run({seed:1}).events[0].id,'signal')
})
