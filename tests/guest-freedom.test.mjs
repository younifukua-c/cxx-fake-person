import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {dawn,decision,estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {travel,tripIssue} from '../src/core/expeditions.js'
import {invitation,inviteNeighbor} from '../src/core/small-talk.js'
import {think} from '../src/core/reflection.js'
import {gate,moveZone} from '../src/core/grounds.js'
import {ironEntry} from '../src/core/property-line.js'
import {choreSpot,finishChore} from '../src/core/yard-work.js'
import {expedition} from '../src/ui/travel.js'
import {logbook} from '../src/ui/reports.js'

function home(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  return {s,w,hero:w.player.person,guest:w.people.gu.person}
}

test('可以先出行，队伍、体力和时间条件依旧生效，不代答复或收取房费',()=>{
  const {s,guest}=home()
  const plan={region:'pine',task:'chop',crew:['zhou'],mode:'assist'}
  const args=[plan.region,plan.task,plan.crew,plan.mode]
  const page=expedition(s,plan,'zhou')
  assert.equal(page,expedition({...s,guest:'leave'},plan,'zhou'))
  assert.match(page,/data-cmd="venture" class="solid">/)
  assert.equal(tripIssue(s,...args),'')
  assert.equal(tripIssue(s,'pine','chop',['gu'],'assist'),'absent')
  assert.equal(tripIssue({...s,minute:1439},...args),'late')
  const stats=s.people.zhou,{energy}=stats
  stats.energy=0
  assert.equal(tripIssue(s,...args),'tired')
  stats.energy=energy
  const {minute,stock:{cash,wood}}=s
  assert.ok(travel(s,...args,'steady'))
  assert.ok(s.stock.wood>wood&&s.minute>minute)
  assert.deepEqual([s.guest,s.life.gate,s.stock.cash,guest.memory.state.started],['waiting',true,cash,false])
  assert.equal(tripIssue(s,...args),'exhausted')
})

test('过夜和自然离开只留下结算记录，旧日志也不泄露来客，保留主动收留与拒绝',()=>{
  for(const mode of ['overnight','leave','refuse','admit']){
    const {s}=home()
    const before=logbook(s)
    if(mode==='overnight')dawn(s)
    else assert.ok(decision(s,mode))
    if(s.guest==='leave'){
      assert.equal(s.journal.filter(r=>r.kind==='leave').length,1)
      assert.ok(!s.life.gate&&!s.discoveries.includes('shut'))
      assert.equal(logbook(s),logbook({...s,journal:s.journal.filter(r=>r.kind!=='leave')}))
    }else{
      assert.notEqual(logbook(s),before)
      assert.equal(s.discoveries.includes('shut'),mode==='refuse')
    }
  }
})

test('自己思考不会披露门外情况，身边家人仍可邀请聊天',()=>{
  const {s,w,hero}=home()
  const lessons=Array.from({length:10},()=>think(s,hero))
  assert.ok(lessons.some(line=>line.includes('镜子')))
  assert.doesNotMatch(lessons.join(' '),/院门|来客|留不留|门铃/)
  moveZone(w.player,'hall',[935,652],0)
  moveZone(w.people.dad,'hall',[1018,652],Math.PI)
  w.people.dad.person.task='watch'
  inviteNeighbor(s,w,3.3)
  assert.equal(invitation(s,w)?.id,'dad')
  assert.ok(!hero.focus&&!hero.walking)
  assert.equal(s.guest,'waiting')
})

test('门外有人也可插闩，门洞被占则不扣精力，之后仍可主动登记并通行',()=>{
  const {s,w,hero,guest}=home()
  const latch=()=>finishChore(s,w,hero,'latch',s.day)
  const {energy}=s.people.zhou
  moveZone(w.player,'yard',choreSpot('latch',hero).at,0)
  moveZone(w.people.dad,'yard',[ironEntry.x,ironEntry.y],0)
  assert.equal(latch(),false)
  assert.equal(s.people.zhou.energy,energy)
  moveZone(w.people.dad,'hall',[1018,652],Math.PI)
  assert.ok(latch())
  assert.ok(s.life.gateLatched)
  assert.equal(s.guest,'waiting')
  moveZone(w.player,'yard',gate,0)
  guest.memory.say('sign')
  assert.ok(w.admit()&&decision(s,'admit'))
  s.life.gate=false
  for(let i=0;i<500&&guest.zone!=='hall';i++)w.tick(.05)
  assert.equal(guest.zone,'hall')
  assert.equal(s.life.gateLatched,false)
})
