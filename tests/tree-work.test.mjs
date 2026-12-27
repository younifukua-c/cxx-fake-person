import test from 'node:test'
import assert from 'node:assert/strict'
import {fruitTrees,fruitStage,fruitPoint,fruitAccess,pickFruit} from '../src/core/orchard.js'
import {treeAction,treeAt,treeApproach,finishTreeAction} from '../src/core/tree-work.js'
import {bitePlant} from '../src/core/held-plant.js'
import {treeChoices} from '../src/ui/tree-work.js'
import {estateTrees,axeRack,axeStand} from '../src/core/woodland.js'
import {groundRise,elevation} from '../src/core/terrain.js'
import {treeGrowth,woodType,storeAxe,fellTree} from '../src/core/timber.js'
import {depth,forestTrees} from '../src/core/country-space.js'
import {yard,moveZone} from '../src/core/grounds.js'
import {valleyOffset} from '../src/core/valley-space.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {restoreWorld,checkpoint} from '../src/core/checkpoint.js'

function campaign(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  moveZone(w.player,'yard',axeStand,0)
  return {w,s,p:w.player.person}
}

test('远行后只清除已完整再生的记录，同日新伐和未长成树木继续保留',()=>{
  const {s,p}=campaign()
  const [old,young,tree]=estateTrees.filter(t=>t.kind==='oak'&&!t.stump)
  const cycle=woodType(old)[1]
  s.day=cycle+1
  s.life.timber={axe:true,cuts:{[old.id]:1,[young.id]:20}}
  assert.equal(treeGrowth(s.life,s.day,old),1)
  const chop={...p,x:tree.x+75,y:tree.y,zone:'yard'}
  assert.ok(fellTree(s,chop,tree))
  assert.deepEqual(s.life.timber.cuts,{[young.id]:20,[tree.id]:s.day})
  assert.equal(treeGrowth(s.life,s.day,old),1)
  assert.equal(fellTree(s,chop,tree),0)
})

test('伐木斧有独立取放位置，打断、跨天、重复回调不结算，采伐点可以续存',()=>{
  const {w,s,p}=campaign()
  const rack=treeAt(s,axeRack[0],axeRack[1]-40,1)
  const axe=treeAction(s,p,rack)
  assert.equal(axe.carry,true)
  assert.equal(finishTreeAction(s,p,rack,axe,s.day).axe,true)
  assert.equal(finishTreeAction(s,p,rack,axe,s.day),undefined)
  const timber=estateTrees.find(t=>t.kind==='elm'),hit={tree:timber}
  const wood=s.stock.wood,energy=s.people[p.id].energy
  assert.ok(treeAction(s,p,hit).error)
  moveZone(w.player,'yard',treeApproach(p,hit,yard),0)
  const action=treeAction(s,p,hit)
  assert.ok(action.tree)
  assert.equal(finishTreeAction(s,p,hit,action,0),undefined)
  assert.equal(finishTreeAction(s,{...p,walking:true},hit,action,s.day),undefined)
  assert.equal(s.stock.wood,wood)
  const logs=finishTreeAction(s,p,hit,action,s.day).logs
  assert.equal(finishTreeAction(s,p,hit,action,s.day),undefined)
  assert.equal(s.stock.wood,wood+logs)
  assert.equal(s.people[p.id].energy,energy-16)
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const loaded=restoreWorld(saved)
  assert.ok(saved.estate.life.timber.axe)
  assert.equal(treeGrowth(saved.estate.life,1,timber),0)
  assert.equal(loaded.player.person.active,null)
  assert.deepEqual([loaded.player.person.x,loaded.player.person.y],[p.x,p.y])
  assert.equal(s.stock.wood,saved.estate.stock.wood)
})

test('树干和果实按世界投影命中，高低枝、手上占用和成熟时间分别生效',()=>{
  const {w,s,p}=campaign()
  for(const tree of estateTrees)assert.equal(treeAt(s,tree.x,tree.y-17,1).tree,tree)
  const tree=fruitTrees[0],apples=tree.fruit.filter(f=>fruitStage(s.life,1,f)==='ripe')
  const start=s.stock.food
  for(const f of [apples.find(f=>f.height<200),apples.find(f=>f.height>300)]){
    const hit=treeAt(s,...fruitPoint(f),2)
    assert.equal(hit.fruit.id,f.id)
    moveZone(w.player,'yard',treeApproach(p,hit,yard),0)
    assert.ok(treeAction(s,{...p,holding:true},hit).error)
    const action=treeAction(s,p,hit)
    assert.equal(action.treePick.lift>0,f.height>300)
    assert.ok(finishTreeAction(s,p,hit,action,1).ok)
    const item=p.heldPlant
    assert.equal(item.sourceId,f.id)
    assert.equal(item.kind,'fruit')
    assert.equal(item.species,'apple')
    assert.equal(item,s.life.keptPlant.item)
    assert.ok(!finishTreeAction(s,p,hit,action,1))
    for(let n=0;n<3;n++)assert.equal(bitePlant(s,p,item.id,n).outcome,'swallowed')
    assert.equal(treeAction(s,p,hit).error,'picked')
    assert.ok(!finishTreeAction(s,p,hit,action,1))
  }
  assert.equal(s.stock.food,start)
  assert.equal(Object.keys(s.life.orchard.picked).length,2)
})

test('拿着关闭的手电时不出采摘图标，摘到一半手被占用也不会空摘',()=>{
  const {w,s,p}=campaign(),tree=fruitTrees[0],fruit=tree.fruit[0]
  const hit=treeAt(s,...fruitPoint(fruit),2)
  moveZone(w.player,'yard',treeApproach(p,hit,yard),0)
  const pick=treeAction(s,p,hit)
  assert.ok(pick.treePick)
  s.life.gear={flashlight:{held:true,on:false}}
  assert.deepEqual(treeChoices(s,p,hit),[])
  assert.equal(treeAction(s,p,hit).error,'busy')
  assert.ok(!finishTreeAction(s,p,hit,pick,s.day))
  assert.equal(fruitStage(s.life,s.day,fruit),'ripe')
  assert.ok(!p.heldPlant)
})

test('果位不迁就身高，无处落脚不能空摘，攀爬中断不结算',()=>{
  const {s,w,p}=campaign(),tree=fruitTrees[0]
  const fruit=tree.fruit.find(f=>f.id==='fuji-5-1-0')
  const original=structuredClone(tree)
  const supply=structuredClone(s.life.orchard),food=s.stock.food
  const hit={tree,fruit}
  moveZone(w.player,'yard',treeApproach(p,hit,yard),0)
  assert.equal(fruitStage(s.life,s.day,fruit),'ripe')
  assert.equal(fruit.support,undefined)
  assert.equal(treeAction(s,p,hit).error,'unreachable')
  assert.equal(pickFruit(s,{...p,climbing:tree.id},fruit.id).reason,'unreachable')
  assert.equal(fruitAccess({...p,height:243},fruit).reach,'ready')
  const high={tree,fruit:tree.fruit.find(f=>f.height>300)}
  moveZone(w.player,'yard',treeApproach(p,high,yard),0)
  const action=treeAction(s,p,high)
  assert.equal(action.treePick.lift,high.fruit.support.h-14)
  assert.ok(!finishTreeAction(s,p,high,{treePick:{...action.treePick,lift:0}},1))
  moveZone(w.player,'yard',axeStand,0)
  assert.ok(!finishTreeAction(s,p,high,action,1))
  assert.deepEqual(s.life.orchard,supply)
  assert.equal(s.stock.food,food)
  assert.deepEqual(tree,original)
})

test('河谷山坡的脚点投影和树木根部一致，外围也按单株记账并分树种再生',()=>{
  const {s,p}=campaign()
  const ridge=estateTrees.filter(t=>t.x>valleyOffset+1800&&t.y<500&&t.altitude>100)
  assert.ok(ridge.length>30)
  for(const tree of ridge){
    const h=groundRise(tree.x,tree.y)
    assert.ok(Math.abs(elevation(tree.x-valleyOffset,tree.y+h*Math.sqrt(1-depth**2))-h)<.3,tree.id)
  }
  const outer=forestTrees(47000,8700,52500,10900).filter(t=>!t.stump)
  const trees=[outer.find(t=>t.kind==='pine'),outer.find(t=>t.kind==='birch')]
  storeAxe(s.life,true)
  for(const tree of trees){
    const hit=treeAt(s,tree.x,tree.y-12,1.5)
    assert.equal(hit.tree.id,tree.id)
    const [x,y]=treeApproach(p,hit,yard),near={...p,x,y}
    assert.ok(finishTreeAction(s,near,hit,treeAction(s,near,hit),1).logs)
    assert.equal(treeGrowth(s.life,1,tree),0)
    assert.equal(treeGrowth(s.life,1+woodType(tree)[1],tree),1)
  }
  assert.ok(treeGrowth(s.life,80,trees[0])<treeGrowth(s.life,80,trees[1]))
  assert.equal(Object.keys(s.life.timber.cuts).length,2)
})
