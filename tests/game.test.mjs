import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import {guests, voices, findings} from '../src/story.js'
import {newNight,register,residents,rollCall,openBarn,finish} from '../src/game.js'

function checkIn(choices,chance=.1) {
  const s=newNight()
  for(const accept of choices)register(s,accept,()=>chance)
  return s
}

test('three guests, one collection entry per clue, local sound and scene files',()=>{
  assert.equal(new Set(findings.map(f=>f.id)).size,16)
  for(const guest of guests){
    for(let i=0;i<5;i++)assert.ok(findings.some(f=>f.id===guest.id+i))
    for(const key of ['','-wait','-rush','-last','-action','-talk'])assert.ok(voices[guest.id+key])
    for(const suffix of ['','-action'])assert.ok(existsSync('public/art/'+guest.id+suffix+'.webp'))
  }
  for(const key of Object.keys(voices))assert.ok(existsSync('public/voice/'+key+'.mp3'))
})

test('a mimic pays the same as promised, one meal per resident, cannot overbook',()=>{
  const s=checkIn([true,true,true])
  assert.equal(residents(s),6)
  assert.equal(s.cash,515)
  assert.equal(s.food,2)
  register(s,true)
  assert.equal(s.index,3)
  assert.equal(s.cash,515)
  s.stage='field'
  assert.deepEqual(rollCall(s).filter(([,ok])=>!ok).map(([n])=>n),['周建山','顾卫东'])
})

test('all eight combinations have a complete outcome and stable settlement',()=>{
  for(let mask=0;mask<8;mask++){
    const s=checkIn([mask&1,mask&2,mask&4])
    assert.equal(s.danger,!!(mask&2))
    assert.equal(s.stage,'dusk')
    s.stage='door'
    openBarn(s,true)
    assert.equal(s.stage,s.danger?'attack':'reunion')
    finish(s,s.danger)
    assert.equal(s.result.savedDad,!s.danger||!!(mask&1))
    assert.equal(s.result.alive,true)
    const first=s.result
    finish(s,false)
    assert.equal(s.result,first)
  }
})

test('a hidden mimic can stay dormant, a father may fight back, a delayed shot can kill the player',()=>{
  for(const [prob,attack] of [[.89999,true],[.90,false]]){
    const s=checkIn([false,true,false],prob)
    assert.equal(s.danger,attack)
  }
  for(const [chance,saved] of [[.179,true],[.18,false]]){
    const s=checkIn([true,true,true])
    s.stage='door'
    openBarn(s,false)
    finish(s,false,()=>chance)
    assert.equal(s.result.alive,saved)
    assert.equal(s.result.savedDad,saved)
  }
})
