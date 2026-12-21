import {test} from 'node:test'
import assert from 'node:assert/strict'
import {character} from '../src/core/characters.js'
import {night,profiles} from '../src/core/catalog.js'
import {scatter,compose} from '../src/core/traits.js'
import {household} from '../src/core/household.js'
import {newEncounter} from '../src/core/encounter.js'

test('same biography, different nights, no leaking clues or offset across replays',()=>{
  for(const [seed,traits] of [[0,['confusion']],[1,[]],[7,['stutter']],[11,['six']],[23,['confusion','six']]]){
    const who=character('gu',{seed})
    assert.deepEqual(who.traits,traits)
    assert.equal(who.profile,profiles.ranger)
    const brain=newEncounter(who)
    assert.equal(brain.say('contact'),undefined)
    brain.notice('screen')
    assert.equal(brain.say('contact'),undefined)
    brain.say('family')
    const answer=brain.say('contact')
    assert.equal(answer.shot,traits.includes('confusion')?'gu-action':undefined)
    assert.equal(brain.state.clues.has('black'),traits.includes('confusion'))
    assert.equal(who.effect.fingers,traits.includes('six')?6:5)
    assert.equal(who.effect.stutter>0,traits.includes('stutter'))
    const replay=character('gu',{seed})
    assert.deepEqual(who.traits,replay.traits)
    assert.equal(newEncounter(replay).history.length,0)
  }
})

test('the same scatter point binds to different authored memories, and automatic traits ignore dialogue',()=>{
  for(const [slot,topic,word] of [['dad','knock','三下'],['mom','dinner','妹妹'],['gu','date','五号'],['zhou','duty','五号']]){
    const reply=traits=>newEncounter(character(slot,{traits})).say(topic).text
    assert.ok(reply(['confusion']).includes(word))
    const extra=slot==='zhou'?['stutter']:['six','stutter']
    assert.equal(reply([]),reply(extra))
    assert.notEqual(reply(['confusion']),reply([]))
    assert.equal(reply([...extra,'confusion']),reply(['confusion']))
  }
})

test('timing combines background, individual variation and load, chat can influence next task',()=>{
  const who=character('mom')
  const work=who.action('idle',3)
  const carrying=who.action('carry',3)
  assert.ok(carrying.pace<work.pace&&carrying.stride<work.stride)
  assert.notEqual(character('mom',{seed:13}).speed,who.speed)
  const route=who.profile.routine
  const checking=heard=>Array.from({length:250},(_,i)=>who.nextActivity(route,2,i,new Set(heard))).filter(i=>route[i].key==='window').length
  assert.ok(checking(['knock'])>checking([]))
  assert.deepEqual(household(11).all.map(p=>p.traits),household(11).all.map(p=>p.traits))
})

test('large compatible pools do not need a custom role branch or precomputed combinations',()=>{
  const traits=Object.fromEntries(Array.from({length:1000},(_,i)=>['voice'+i,{weight:i+1,stutter:.14}]))
  traits.unsupported={weight:1e8,storyHook:'notWritten'}
  const config={...night,traits,extraChance:1,limit:4,risk:{gu:1}}
  const result=scatter(profiles.ranger,42,'gu',config)
  assert.equal(new Set(result).size,4)
  assert.ok(!result.includes('unsupported'))
  assert.equal(compose(profiles.ranger,result,config).stutter,.14)
})
