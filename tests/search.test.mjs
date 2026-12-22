import {test} from 'node:test'
import assert from 'node:assert/strict'
import {household} from '../src/core/household.js'
import {searchPocket,belongings} from '../src/core/search.js'

test('searching a garment only reveals evidence actually found',()=>{
  const {gu:{person:p}}=household(0).people
  const {memory}=p
  assert.equal(searchPocket(p,'coat',.1,.12),undefined)
  assert.equal(searchPocket(p,'coat',.31,.75).id,'empty')
  assert.equal(memory.mayAsk('screen'),false)
  assert.equal(searchPocket(p,'coat',.67,.75).id,'phone')
  assert.equal(memory.mayAsk('screen'),true)
  assert.equal(memory.mayAsk('contact'),false)
  const before=memory.snapshot()
  searchPocket(p,'coat',.67,.75)
  assert.deepEqual(memory.snapshot(),before)
  memory.say('family')
  assert.equal(memory.mayAsk('contact'),true)
  assert.match(memory.say('contact').text,/这就是我女儿/)
  assert.equal(memory.mayAsk('bag'),false)
  assert.equal(searchPocket(p,'pack',.5,.61).id,'patch')
  assert.equal(memory.mayAsk('bag'),true)
})

test('restoring the same person keeps what they heard, without writing new memories',()=>{
  const {gu:{person:p}}=household(1).people
  p.memory.say('family')
  assert.equal(p.memory.mayAsk('contact'),false)
  searchPocket(p,'coat',.67,.73)
  const copy=household(1).people.gu.person
  copy.memory.restore(p.memory.snapshot())
  assert.equal(copy.memory.mayAsk('contact'),true)
  assert.match(copy.memory.say('contact').text,/没联系上/)
})

test('parents have independent pockets, no inherited visitor story',()=>{
  const {dad:{person:dad},mom:{person:mom}}=household(0).people
  assert.equal(belongings(mom.profile,'pack'),undefined)
  assert.equal(mom.memory.mayAsk('herb'),false)
  assert.equal(searchPocket(dad,'coat',.33,.7).id,'key')
  assert.match(dad.memory.say('hand').text,/谷仓/)
  assert.equal(mom.memory.mayAsk('hand'),false)
  assert.equal(searchPocket(mom,'coat',.5,.53).id,'sprig')
  assert.match(mom.memory.say('herb').text,/迷迭香/)
  for(const p of [mom,dad])assert.equal(p.memory.state.clues.has('crack'),false)
})

test('a shared outfit cannot inject evidence into an incompatible story',()=>{
  const p=household(0).people.gu.person
  const other={...p,profile:{...p.profile,facts:[]}}
  assert.equal(searchPocket(other,'coat',.67,.71).id,'empty')
  assert.equal(p.memory.state.clues.size,0)
})
