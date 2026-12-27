import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {visitGarden} from '../src/core/garden.js'
import {pullPlant} from '../src/core/foot-plants.js'
import {handsBusy,waterBlock} from '../src/core/drinking.js'
import {holdPlant,releasePlant,canHoldPlant,canBite,bitePlant} from '../src/core/held-plant.js'
import {wildflowers} from '../src/core/wildflowers.js'
import {lawnSites} from '../src/core/plant-sites.js'

function game(seed=0){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  return {s,w,p:w.player.person}
}
function reload(s,w){
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  return {s:save.estate,p:restoreWorld(save).player.person}
}

const roots=[]
lawnSites(root=>roots.push(root))
function grass(choose){
  const scene=game(1)
  const {s,p}=scene
  for(const root of roots){
    Object.assign(p,{zone:'yard',x:root.x,y:root.y})
    if(!pullPlant(s,p,root.id))continue
    const item=p.heldPlant
    if(choose(item))return {...scene,item,body:s.people[p.id]}
    releasePlant(s,p)
  }
  assert.fail('No matching lawn sample')
}

test('pulling a plant takes the hand and cannot displace another item or silently pick a second plant',()=>{
  const {s,p,w,item}=grass(()=>true)
  assert.equal(item.kind,'grass')
  assert.equal(item.portion,1)
  assert.ok(handsBusy(p))
  assert.equal(waterBlock(p,s.life),'hands')
  const flower=wildflowers[0]
  moveZone(w.player,'yard',[flower.x,flower.y],0)
  assert.ok(!pullPlant(s,p,flower.id))
  assert.equal(p.heldPlant,item)
  assert.equal(s.life.cutFlowers,undefined)
  assert.equal(releasePlant(s,p),item)
  assert.equal(releasePlant(s,p),false)
  s.life.pantry={held:'pepper'}
  assert.ok(!canHoldPlant(s,p)&&!pullPlant(s,p,flower.id))
  s.life.pantry.held=null
  assert.ok(pullPlant(s,p,flower.id))
  assert.equal(p.heldPlant.bloom,flower.kind)
  assert.notEqual(p.heldPlant.id,item.id)
  assert.ok(!holdPlant(s,p,item))
  const loaded=reload(s,w)
  assert.equal(loaded.p.houseCarry,'plant')
  assert.equal(loaded.p.heldPlant,loaded.s.life.keptPlant.item)
  assert.deepEqual(loaded.p.heldPlant,JSON.parse(JSON.stringify(p.heldPlant)))
})

test('weeding needs a complete pull and a vacant hand, and closing the garden keeps that weed',()=>{
  const {s,p,w}=game()
  moveZone(w.player,'yard',sites.garden.at,0)
  const visit=visitGarden(s,p)
  const {beds}=s.life.garden
  const energy=s.people[p.id].energy
  assert.equal(visit.finish('weed',1,1),'further')
  assert.ok(!p.heldPlant&&beds[1].weed)
  assert.equal(visit.finish('weed',1,140),'')
  assert.ok(!beds[1].weed&&beds[4].weed)
  assert.equal(visit.finish('weed',4,140),'away')
  assert.ok(beds[4].weed)
  assert.equal(s.people[p.id].energy,energy-1)
  visit.close()
  const loaded=reload(s,w)
  assert.equal(loaded.p.heldPlant.kind,'weed')
  assert.equal(loaded.p.heldPlant.sourceId,'weed:1')
  assert.equal(loaded.p.heldPlant.id,p.heldPlant.id)
  assert.equal(visitGarden(s,p),null)
})

test('releasing and retrieving a half-eaten plant retains mouthfuls and a rejected bite cannot be farmed',()=>{
  const {s,p,w,item,body}=grass(o=>!o.toxic&&o.rejectAt===2)
  const before=body.full
  assert.ok(canBite(s,p))
  assert.equal(bitePlant(s,p,'stale',0),false)
  p.active={task:'handleItem'}
  assert.equal(bitePlant(s,p,item.id,0),false)
  delete p.active
  assert.equal(bitePlant(s,p,item.id,0).outcome,'swallowed')
  assert.equal(item.portion,2/3)
  assert.equal(body.full,before+1)
  assert.equal(bitePlant(s,p,item.id,0),false)
  assert.ok(holdPlant(s,p,releasePlant(s,p)))
  assert.equal(p.heldPlant,item)
  const loaded=reload(s,w)
  const stats=loaded.s.people[p.id]
  const {full,mood,strain,foodLoad}=stats
  const result=bitePlant(loaded.s,loaded.p,item.id,1)
  assert.deepEqual(result,{outcome:'rejected',portion:1/3})
  assert.ok(stats.mood<mood&&stats.strain>strain)
  assert.equal(stats.full,full)
  assert.equal(stats.foodLoad,foodLoad)
  assert.ok(!canBite(loaded.s,loaded.p))
  assert.equal(bitePlant(loaded.s,loaded.p,item.id,2),false)
  assert.equal(releasePlant(loaded.s,loaded.p).id,item.id)
})

test('toxic material survives save and reload, hurts health and mood and does not feed',()=>{
  const {s,p,w,item}=grass(o=>o.toxic)
  const loaded=reload(s,w)
  const stats=loaded.s.people[p.id]
  const {health,full,mood,strain}=stats
  assert.ok(loaded.p.heldPlant.toxic)
  assert.equal(bitePlant(loaded.s,loaded.p,item.id,0).outcome,'poisoned')
  assert.ok(stats.health<health&&stats.mood<=mood-20&&stats.strain>=strain+30)
  assert.equal(stats.full,full)
  assert.equal(loaded.p.heldPlant.portion,2/3)
  assert.equal(loaded.s.life.changes[0].reason,'plantPoison')
})

test('only the last explicit bite clears the hand, fruit adds both food and water',()=>{
  const {s,p,w}=game()
  const stats=s.people[p.id],before={...stats}
  assert.ok(holdPlant(s,p,{id:'peach-01',kind:'fruit',height:11,radius:6,stage:'ripe'}))
  const item=p.heldPlant
  assert.equal(item.radius,6)
  assert.equal(item.toxic,false)
  for(let i=0;i<3;i++){
    assert.equal(item.bites,i)
    assert.equal(bitePlant(s,p,item.id,i).outcome,'swallowed')
    assert.equal(handsBusy(p),i<2)
  }
  assert.equal(stats.full,before.full+12)
  assert.equal(stats.water,before.water+6)
  assert.ok(stats.foodLoad>0&&stats.liquidLoad>0)
  assert.equal(s.life.keptPlant,undefined)
  assert.equal(reload(s,w).p.heldPlant,undefined)
  assert.equal(holdPlant(s,p,item),false)
  assert.equal(bitePlant(s,p,item.id,2),false)
})
