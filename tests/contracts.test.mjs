import test from 'node:test'
import assert from 'node:assert/strict'
import {household} from '../src/core/household.js'
import {night,profiles} from '../src/core/catalog.js'
import {supports,invalidTrait} from '../src/core/trait-contracts.js'
import {compose,scatter} from '../src/core/traits.js'
import {patrol,routeFor} from '../src/core/rounds.js'
import {porch} from '../src/core/room.js'
import {loadLanguage,registerLocale,msg,caption,assetFor,promptFor} from '../src/languages.js'

test('absent hooks, anatomical support, background and conflicts gate authored effects',()=>{
  const {ranger,keeper}=profiles
  const traits=night.traits
  assert.ok(!supports(keeper,traits.six))
  assert.ok(supports(ranger,traits.six))
  assert.ok(!supports(ranger,{...traits.six,facts:['notInScript']}))
  const blank={...ranger,deviations:{}}
  assert.ok(!supports(blank,traits.confusion))
  assert.ok(!supports({...blank,deviations:{confusion:{wrong:{text:'?'}}}},traits.confusion))
  assert.throws(()=>compose(blank,['confusion'],night),/不支持/)
  assert.ok(invalidTrait({newEffect:12}))
  assert.ok(invalidTrait({fingers:9}))
  const conflict={...night,extraChance:1,risk:{gu:1},traits:{six:traits.six,stutter:{...traits.stutter,excludes:['six']}}}
  assert.throws(()=>compose(ranger,['six','stutter'],conflict),/互斥/)
  for(let n=0;n<100;n++)assert.equal(scatter(ranger,n,'gu',conflict).length,1)
})

test('before admission no event can dispatch the guest indoors, then the same guest can be rechecked',()=>{
  for(const seed of [0,1,7,11,23]){
    const w=household(seed),guest=w.people.gu,p=guest.person
    assert.equal(w.admit(),false)
    assert.equal(patrol(p),undefined)
    for(let i=0;i<450;i++){
      if(i%75===0)w.events.fire(i%150===0?'signal':'steps')
      w.tick(.1)
      assert.ok(porch.walkable([p.x,p.y]))
    }
    const initial=p.traits
    p.memory.notice('screen')
    p.memory.say('family')
    p.memory.say('sign')
    assert.ok(w.admit())
    assert.equal(w.admit(),false)
    const visits=patrol(p)
    assert.equal(p.memory.wait(300,false),undefined)
    w.tick(12)
    assert.equal(guest.location(),'dining')
    visits.enter(visits.at('dining'))
    assert.ok(visits.topics().includes('dinnerWait'))
    p.memory.say('dinnerWait')
    visits.enter(visits.at('hearth'))
    assert.ok(visits.topics().includes('dinnerRecall'))
    visits.enter(visits.next)
    assert.ok(!visits.topics().includes('secondPhone'))
    assert.ok(!visits.topics().includes('hayLight'))
    assert.deepEqual(visits.examine(1500,236),['hayLight'])
    visits.enter(visits.next)
    assert.ok(!visits.topics().includes('washNoise'))
    assert.ok(p.memory.state.asked.has('family')&&p.memory.state.clues.has('crack'))
    assert.equal(p.traits,initial)
    assert.equal(guest.person,p)
    assert.equal(w.player.person.id,'zhou')
  }
  assert.throws(()=>routeFor({...profiles.ranger,appearance:{model:'unknown'}}),/镜头/)
})

test('subtitles, interface and artwork resolve independently without changing the story',async()=>{
  const p=household(1).people.gu.person
  const answer=p.memory.say('work')
  assert.equal(await loadLanguage('en-US'),'en-US')
  assert.equal(msg('watch'),'Inspect')
  assert.match(caption(p,answer),/forest ranger/)
  assert.match(promptFor(p,'work'),/name/)
  registerLocale('ja-JP',{messages:{watch:'観察'},assets:{signing:'signing-ja'}})
  assert.equal(await loadLanguage('ja-JP'),'ja-JP')
  assert.equal(msg('watch'),'観察')
  assert.equal(msg('sign'),'登记')
  assert.equal(caption(p,answer),answer.text)
  assert.equal(assetFor('signing'),'signing-ja')
  assert.equal(assetFor('gu'),'gu')
  assert.equal(await loadLanguage('../bad'),'zh-CN')
  assert.equal(p.memory.history.length,1)
  const repeated=household(7).people.gu.person
  assert.match(caption(repeated,repeated.memory.say('work')),/……/)
})
