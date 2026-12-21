import {test} from 'node:test'
import assert from 'node:assert/strict'
import {household} from '../src/core/household.js'
import {handling} from '../src/core/handling.js'
import {stops,facing} from '../src/core/room.js'
import {angle} from '../src/core/gait.js'

function session(){
  const world=household(0)
  const log=[]
  const actions=handling(world,id=>log.push(id))
  const advance=(until,max=30)=>{
    for(let i=0;i<max*60;i++){
      world.tick(1/60);actions.tick(1/60)
      if(until())return
    }
    assert.fail('动作未完成 '+String(until))
  }
  return {world,player:world.player,actions,log,advance}
}

test('the search waits for facing and foot contact, interruption leaves the box in place',()=>{
  const {player,log,actions,advance}=session()
  actions.openBox()
  advance(()=>player.person.active?.started)
  const p=player.person
  assert.deepEqual([p.x,p.y],stops.store)
  assert.ok(Math.abs(angle(p.heading-facing.store))<.105)
  assert.equal(p.gait.moving,null)
  advance(()=>actions.box.lid===1)
  actions.cancel()
  player.go(stops.stove)
  advance(()=>!p.walking)
  assert.equal(actions.box.taken,false)
  assert.equal(actions.box.lid,1)
  actions.openBox()
  advance(()=>log.includes('stored'))
  actions.openBox()
  advance(()=>log.includes('empty'))
  assert.equal(log.filter(e=>e==='supply').length,1)
})

test('soup stays in hand after a redirect, can be delivered once, and actors resume work',()=>{
  const {player,log,world,actions,advance}=session()
  player.go(stops.mother,actions.deliver)
  advance(()=>actions.soup.owner==='mom')
  assert.equal(log.includes('served'),false)
  advance(()=>actions.soup.owner==='zhou'&&player.person.walking)
  actions.cancel()
  player.go([711,758])
  advance(()=>!player.person.walking)
  assert.equal(player.person.holding,true)
  assert.equal(actions.soup.owner,'zhou')
  assert.equal(actions.soup.delivered,false)
  actions.deliver()
  advance(()=>log.includes('served'))
  assert.equal(actions.soup.owner,'gu')
  actions.deliver()
  advance(()=>!actions.soup.owner)
  assert.equal(log.filter(e=>e==='served').length,1)
  assert.equal(log.filter(e=>e==='clink').length,2)
  for(const id of ['mom','gu'])assert.equal(world.people[id].person.reserved,false)
})

test('counter fixtures do not perform while still turning',()=>{
  const {player,advance}=session()
  for(const id of ['drawer','radio','ledger']){
    const p=player.person
    player.go(stops[id],()=>{p.target=facing[id];player.perform('search',.9)})
    advance(()=>p.active?.started)
    assert.ok(Math.abs(angle(p.heading-facing[id]))<.105)
    assert.equal(p.gait.moving,null)
    advance(()=>!p.active)
  }
})
