import test from 'node:test'
import assert from 'node:assert/strict'
import {night,profiles} from '../src/core/catalog.js'
import {invalidTrait,supports} from '../src/core/trait-contracts.js'
import {household,newHousehold} from '../src/core/household.js'
import {estate,decision} from '../src/core/estate.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {lookAt,learn} from '../src/ui/findings.js'
import {phoneAction,phoneOffer,stepPhone} from '../src/core/phone-actions.js'
import {patrol} from '../src/core/rounds.js'

test('normal-only play skips scatter for every role and leaves baseline seed fixtures intact',()=>{
  for(const seed of [0,1,2,5,11,15,16,17262352])for(const classic of [false,true]){
    const game=newHousehold(seed,classic)
    for(const p of game.all){
      assert.deepEqual(p.traits,[])
      assert.equal(p.effect.fingers,5)
      assert.ok(!p.effect.swappedHands&&!p.effect.crookedThumb)
    }
    assert.equal(game.people.gu.person.phoneHand,household(seed).people.gu.person.phoneHand)
  }
  assert.deepEqual(household(17262352).people.gu.person.traits,['six'])
})

test('the arm is stable across admission, visits and save; reversal is independent',()=>{
  for(const [seed,side] of [[1,'left'],[16,'right'],[15,'left']]){
    const world=household(seed),s=estate(world),guest=world.people.gu.person
    assert.equal(guest.phoneHand,side)
    assert.deepEqual(guest.traits,seed===15?['swappedHands']:[])
    guest.memory.say('sign')
    assert.ok(world.admit()&&decision(s,'admit'))
    const visits=patrol(guest)
    while(visits.next){
      visits.enter(visits.next)
      assert.equal(guest.phoneHand,side)
    }
    const save=checkpoint(s,world,{box:{},soup:{}},{})
    const restored=restoreWorld(JSON.parse(JSON.stringify(save))).people.gu.person
    assert.equal(restored.phoneHand,side)
    assert.deepEqual(restored.traits,guest.traits)
    assert.ok(!s.discoveries.includes('swappedHands'))
  }
})

test('watching and short angle changes never time out, even without zoom',()=>{
  const step=phoneOffer()
  const front={focus:'idle',distance:.31},edge={focus:'away',distance:1.18}
  assert.equal(step(90,null),undefined)
  assert.equal(step(40,front),undefined)
  for(let i=0;i<8;i++){
    assert.equal(step(1.8,edge),undefined)
    assert.equal(step(.2,front),undefined)
  }
  // Moving back interrupts the withdrawal even before the screen reappears.
  assert.equal(step(2,{focus:'away',distance:1.72}),undefined)
  assert.equal(step(1.5,edge),undefined)
  assert.equal(step(12,front),undefined)
  assert.equal(step(6,edge,false),undefined)
  assert.equal(step(2.5,edge),'offer')
  assert.equal(step(8,front),undefined)
  assert.equal(step(2.5,edge),undefined)
  assert.equal(step(3.2,edge),'withdraw')
  assert.equal(step(12,edge),undefined)
})

test('examining the grip, resetting the camera and simply standing still all hold the offer',()=>{
  const step=phoneOffer()
  const hand={focus:'reading',distance:1.92},away={focus:'away',distance:2.3}
  assert.equal(step(30,{focus:'away',distance:1.6}),undefined)
  assert.equal(step(12,hand),undefined)
  assert.equal(step(18,{focus:'idle',distance:.3}),undefined)
  assert.equal(step(2.9,away),undefined)
  assert.equal(step(.4,hand),undefined)
  assert.equal(step(3.1,away),'lower')
  assert.equal(step(20,away),undefined)
})

test('phone action checks before presenting, can stop at use and never swipes when stowing',()=>{
  const phone=phoneAction(),phases=new Set()
  for(let i=0;i<180;i++)phases.add(phone.advance(1/30,'use').phase)
  assert.deepEqual([...phases],['reach','draw','look','tap','wait','swipe','check'])
  assert.equal(phone.advance(.05,'phone').phase,'turn')
  for(let i=0;i<40;i++)phone.advance(1/30,'phone')
  assert.equal(phone.advance(.01,'phone').phase,'present')
  for(const stop of ['tap','swipe','present']){
    phone.reset()
    let action
    for(let i=0;i<200&&action?.phase!==stop;i++)action=phone.advance(1/30,'phone')
    assert.equal(action.phase,stop)
    for(let i=0;i<100;i++){
      const returning=phone.advance(1/30,null)
      assert.ok(['rest','stow'].includes(returning.phase))
      assert.equal(returning.press,0)
    }
    assert.equal(phone.advance(0,null).pose,0)
  }
})

test('an active display wakes under the first press and settles on the next page before turning',()=>{
  for(const fps of [9,24,60]){
    const phone=phoneAction()
    let awake=false,moving=false,finished=false
    for(let i=0;i<6*fps;i++){
      const s=phone.advance(1/fps,'phone')
      if(s.wake>0&&!awake){
        assert.ok(s.press>.98&&s.phase==='tap')
        awake=true
      }
      if(s.page>0&&!moving){
        assert.ok(awake&&s.phase==='swipe'&&s.press>.98)
        moving=true
      }
      if(s.phase==='turn'||s.phase==='present'){
        assert.ok(moving&&s.page===1&&s.wake===1&&!s.reach)
        finished=true
      }
    }
    assert.ok(finished)
    for(let i=0;i<5*fps;i++)phone.advance(1/fps,null)
    const rest=phone.advance(0,null)
    assert.equal(rest.wake+rest.page,0)
  }
})

test('the same gesture survives a change of view without saving or sharing the animation clock',()=>{
  const world=newHousehold(16),p=world.people.gu.person,other=world.people.dad.person
  p.gesture='phone'
  for(let i=0;i<82;i++)stepPhone(p,1/30)
  assert.ok(p.phonePose.wake>0)
  const before=p.phonePose
  other.gesture='use'
  stepPhone(other,.1)
  assert.equal(other.phonePose.phase,'reach')
  for(let i=0;i<80;i++)stepPhone(p,1/30)
  assert.equal(p.phonePose,before)
  assert.equal(p.phonePose.phase,'present')
  const save=checkpoint(estate(world),world,{box:{},soup:{}},{})
  assert.ok(!JSON.stringify(save).includes('phonePose'))
  p.gesture=null
  for(let i=0;i<100;i++)stepPhone(p,1/30)
  assert.equal(p.phonePose,undefined)
  other.gesture='write'
  stepPhone(other,.1)
  assert.equal(other.phonePose,undefined)
})

test('thumb kink is a grip-only clue, independent of reversal or a sixth digit',()=>{
  assert.ok(invalidTrait({crookedThumb:1}))
  assert.ok(!supports(profiles.father,night.traits.crookedThumb))
  assert.ok(supports(profiles.ranger,night.traits.crookedThumb))
  const world=household(48),s=estate(world),p=world.people.gu.person
  assert.deepEqual(p.traits,['crookedThumb'])
  assert.equal(p.effect.swappedHands,false)
  const shot=p.profile.appearance.hands
  for(const [topic,contact] of [['hand',false],['face',true],['phone',true]])lookAt(s,p,topic,shot,contact)
  assert.ok(!s.discoveries.includes('crookedThumb'))
  for(let i=0;i<2;i++)lookAt(s,p,'hand',shot,true)
  assert.equal(s.discoveries.filter(id=>id==='crookedThumb').length,1)
  const saved=checkpoint(s,world,{box:{taken:false},soup:{delivered:false}},{})
  assert.equal(restoreWorld(saved).people.gu.person.effect.crookedThumb,true)
  const normal=household(1).people.gu.person
  assert.equal(normal.effect.crookedThumb,false)
  const both=household(1,{gu:{traits:['crookedThumb','swappedHands']}}).people.gu.person
  assert.ok(both.effect.swappedHands&&both.effect.crookedThumb)
})

test('reversed hands need an observable hand, independently of digit count and memory',()=>{
  assert.ok(invalidTrait({swappedHands:'true'}))
  assert.ok(!supports(profiles.keeper,night.traits.swappedHands))
  assert.ok(supports(profiles.father,night.traits.swappedHands))
  assert.ok(supports(profiles.mother,night.traits.swappedHands))
  assert.deepEqual(household(1).people.gu.person.traits,[])
  const normal=household(1).people.gu.person
  const reversed=household(15).people.gu.person
  assert.deepEqual(reversed.traits,['swappedHands'])
  assert.equal(reversed.effect.swappedHands,true)
  assert.equal(normal.effect.swappedHands,false)
  assert.equal(reversed.effect.fingers,5)
  const both=household(1,{gu:{traits:['swappedHands','six']}}).people.gu.person
  assert.equal(both.effect.swappedHands,true)
  assert.equal(both.effect.fingers,6)
  assert.equal(both.memory.say('family').text,normal.memory.say('family').text)
})

test('only actual hand examination records the feature, including after admission and resume',()=>{
  const world=household(15),s=estate(world),guest=world.people.gu.person
  const props={box:{taken:false},soup:{delivered:false}}
  learn(s,guest,'hello')
  lookAt(s,guest,'hand','wrong')
  lookAt(s,guest,'face',guest.profile.appearance.hands)
  assert.ok(!s.discoveries.includes('swappedHands'))
  guest.memory.say('sign')
  assert.ok(world.admit())
  assert.ok(decision(s,'admit'))
  world.tick(12)
  const saved=JSON.parse(JSON.stringify(checkpoint(s,world,props,{})))
  const restored=restoreWorld(saved).people.gu.person
  assert.deepEqual(restored.traits,guest.traits)
  assert.equal(restored.effect.swappedHands,true)
  for(let i=0;i<2;i++)lookAt(s,restored,'hand',restored.profile.appearance.hands)
  assert.equal(s.discoveries.filter(id=>id==='swappedHands').length,1)
  assert.ok(!s.discoveries.includes('six'))
  saved.estate.people.gu.traits=[]
  assert.equal(restoreWorld(saved).people.gu.person.effect.swappedHands,false)
})
