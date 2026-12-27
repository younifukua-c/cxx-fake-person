import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {barnStops} from '../src/core/barn-space.js'
import {finishChore,obstacle} from '../src/core/yard-work.js'
import {woodRack,useFixture,woodBundles} from '../src/core/farm-fixtures.js'
import {canHoldSupply,holdSupply,releaseSupply,storeSupply,supplyStatus,supplyStops} from '../src/core/held-supply.js'

function game(){
  const w=newHousehold(2),s=estate(w)
  initLife(s,w)
  return {s,w,p:w.player.person}
}
function reload(s,w){
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const restored=restoreWorld(save)
  return {s:save.estate,w:restored,p:restored.player.person}
}
function approach(w,id){
  const {zone,at}=supplyStops[id]
  moveZone(w.player,zone,at,0)
}

test('a player carries barn wood to the hearth without converting it twice across saves',()=>{
  let {s,w,p}=game()
  moveZone(w.player,'yard',barnStops.wood.at,0)
  const wood=s.stock.wood
  assert.equal(finishChore(s,w,p,'wood',s.day),true)
  assert.equal(s.stock.wood,wood)
  assert.equal(p.houseCarry,'supply')
  const id=p.heldSupply.id
  assert.equal(finishChore(s,w,p,'wood',s.day),false)
  assert.equal(supplyStatus(s,p),'away')
  ;({s,w,p}=reload(s,w))
  assert.equal(p.heldSupply.id,id)
  assert.equal(p.heldSupply,s.life.keptSupply.item)
  assert.equal(s.stock.wood,wood)
  approach(w,'fridge')
  assert.equal(storeSupply(s,p),false)
  approach(w,'stove')
  assert.equal(supplyStatus(s,p,'stove'),'ready')
  assert.equal(storeSupply(s,p,id,'stores'),false)
  assert.equal(storeSupply(s,p,'stale','stove'),false)
  assert.ok(storeSupply(s,p,id,'stove'))
  assert.equal(storeSupply(s,p),false)
  ;({s,w,p}=reload(s,w))
  assert.equal(s.stock.wood,wood+1)
  assert.equal(p.heldSupply,undefined)
  assert.equal(supplyStatus(s,p),'empty')
})

test('busy hands cannot claim wood or another farm object or spend a daily pickup',()=>{
  const {s,w,p}=game()
  moveZone(w.player,'yard',woodRack.stand,0)
  const before=woodBundles(s.life)
  s.life.pantry={held:'salt'}
  assert.equal(useFixture(s,p,woodRack,'stack'),'free')
  assert.equal(woodBundles(s.life),before)
  s.life.pantry.held=null
  assert.equal(useFixture(s,p,woodRack,'stack'),'lifted')
  const item=p.heldSupply
  assert.equal(useFixture(s,p,woodRack,'stack'),'free')
  assert.equal(woodBundles(s.life),before-1)
  for(const action of ['straw','grain','wood']){
    moveZone(w.player,'yard',barnStops[action].at,0)
    assert.equal(obstacle(s,p,action),'carrying')
    assert.equal(finishChore(s,w,p,action,s.day),false)
    assert.equal(s.life.plan.chores?.[action],undefined)
    assert.equal(item,p.heldSupply)
  }
})

test('retrieving the same eggs preserves identity and only the fridge can accept them',()=>{
  const {s,w,p}=game()
  const food=s.stock.food
  assert.ok(canHoldSupply(s,p))
  assert.equal(holdSupply(s,p,{kind:'other'}),false)
  assert.ok(holdSupply(s,p,{kind:'eggs'}))
  const item=releaseSupply(s,p)
  assert.equal(releaseSupply(s,p),false)
  assert.ok(holdSupply(s,p,item))
  assert.equal(p.heldSupply,item)
  assert.equal(s.life.supplySerial,1)
  approach(w,'stores')
  assert.equal(storeSupply(s,p),false)
  approach(w,'fridge')
  for(const key of ['walking','active','private','recovery','onLoft']){
    p[key]=true
    assert.equal(supplyStatus(s,p),'busy')
    assert.equal(storeSupply(s,p),false)
    p[key]=false
  }
  assert.equal(s.stock.food,food)
  assert.ok(storeSupply(s,p,item.id,'fridge'))
  assert.equal(s.stock.food,food+1)
  assert.equal(holdSupply(s,p,item),false)
})

test('residents on a supply job still deliver to stores without taking the player’s item',()=>{
  const {s,w,p}=game()
  assert.ok(holdSupply(s,p,{kind:'eggs'}))
  const worker=w.people.dad,wood=s.stock.wood
  moveZone(worker,'yard',barnStops.wood.at,0)
  assert.ok(finishChore(s,w,worker.person,'wood',s.day))
  assert.equal(s.stock.wood,wood+1)
  assert.equal(worker.person.heldSupply,undefined)
  assert.equal(s.life.keptSupply.item,p.heldSupply)
})
