import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {yard,door,moveZone} from '../src/core/grounds.js'
import {depth} from '../src/core/country-space.js'
import {bitePlant} from '../src/core/held-plant.js'
import {heldForPlacement,setDown,throwHeld,retrieve,placementStand} from '../src/core/hand-placement.js'
import {advanceFlights} from '../src/core/hand-flight.js'
import {fruitTrees,fruitPoint,fruitStage,fruitReach,treeStand,pickFruit} from '../src/core/orchard.js'

function entry(){
  const world=newHousehold(3),s=estate(world)
  initLife(s,world)
  return {world,s,p:world.player.person}
}
const ripe=tree=>tree.fruit.filter(f=>fruitStage({},1,f)==='ripe')

test('six varieties have stable, separated fruit on branch tips and reachable picking positions',()=>{
  assert.deepEqual(fruitTrees.map(t=>t.species),['apple','pear','peach','cherry','apple','plum'])
  const keys=new Set()
  for(const tree of fruitTrees){
    const spurs=tree.arms.flatMap(arm=>arm.spurs.map(spur=>spur.anchor))
    assert.ok(!yard.walkable([tree.x,tree.y]))
    assert.deepEqual(yard.route(door.yard,treeStand(tree)).at(-1),treeStand(tree))
    const heights=new Set(),stages=new Set()
    for(const [i,f] of tree.fruit.entries()){
      assert.ok(!keys.has(f.id))
      keys.add(f.id)
      assert.ok(spurs.includes(f.anchor)&&f.anchor[1]>f.height)
      const [u,v]=fruitPoint(f)
      assert.equal(u,tree.x+f.dx)
      assert.ok(Math.abs(tree.y+f.dz*depth-f.height*Math.sqrt(1-depth**2)-v)<1e-7)
      for(const other of tree.fruit.slice(i+1)){
        const [a,b]=fruitPoint(other)
        assert.ok(Math.hypot(u-a,v-b)>f.size+other.size)
      }
      const at=treeStand(tree,f),[x,y]=at
      assert.ok(yard.walkable(at))
      assert.deepEqual(yard.route(treeStand(tree),at).at(-1),at)
      const here={x,y,height:225,zone:'yard'}
      const stage=fruitStage({},1,f)
      stages.add(stage)
      const reach=fruitReach({},here,f)
      if(stage==='ripe'&&reach!=='unreachable')heights.add(reach)
      if(reach==='climb')assert.ok(f.support)
      assert.equal(fruitReach({},{...here,climbing:tree.id},f),reach==='climb'?'ready':reach)
    }
    assert.deepEqual(stages,new Set(['ripe','overripe','green']))
    assert.deepEqual(heights,new Set(['ready','climb']))
  }
  assert.equal(keys.size,140)
})

test('a picked apple survives a save in the hand and blocks another pick until eaten',()=>{
  const {s,p,world}=entry(),tree=fruitTrees[0]
  const [low,second]=ripe(tree),high=ripe(tree).at(-1)
  delete s.life.orchard
  assert.equal(pickFruit(s,p,high.id).reason,'far')
  moveZone(world.player,'yard',treeStand(tree,high),0)
  assert.equal(pickFruit(s,p,high.id).reason,'climb')
  assert.equal(s.life.orchard,undefined)
  p.climbing=tree.id
  const before=s.stock.food
  assert.ok(pickFruit(s,p,high.id).ok)
  assert.equal(pickFruit(s,p,high.id).reason,'picked')
  const apple=p.heldPlant
  assert.equal(apple.sourceId,high.id)
  assert.equal(apple.radius,high.size)
  assert.equal(bitePlant(s,p,apple.id,0).portion,2/3)
  assert.equal(s.stock.food,before)
  const save=JSON.parse(JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{})))
  const fresh=restoreWorld(save),q=fresh.player.person,after=save.estate
  assert.ok(!q.climbing)
  assert.equal(q.heldPlant,after.life.keptPlant.item)
  assert.equal(q.heldPlant.id,apple.id)
  assert.equal(q.heldPlant.portion,2/3)
  assert.equal(pickFruit(after,q,high.id).reason,'picked')
  assert.equal(fruitStage(after.life,2,high),'gone')
  assert.equal(fruitStage(after.life,3,high),'green')
  assert.equal(fruitStage(after.life,7,high),'ripe')
  assert.equal(fruitStage(after.life,10,high),'overripe')
  moveZone(fresh.player,'yard',treeStand(tree,low),0)
  assert.equal(pickFruit(after,q,low.id).reason,'busy')
  assert.equal(fruitStage(after.life,1,low),'ripe')
  assert.equal(bitePlant(after,q,apple.id,0),false)
  assert.equal(bitePlant(after,q,apple.id,1).portion,1/3)
  assert.equal(bitePlant(after,q,apple.id,2).portion,0)
  assert.ok(!q.heldPlant)
  assert.ok(pickFruit(after,q,low.id).ok)
  assert.equal(q.heldPlant.sourceId,low.id)
  assert.notEqual(q.heldPlant.id,apple.id)
  assert.equal(after.stock.food,before)
  assert.deepEqual(Object.keys(after.life.orchard.picked),[high.id,low.id])
  assert.equal(after.life.orchard.basket,undefined)
  assert.equal(fruitStage(after.life,1,second),'ripe')
})

test('a bitten apple keeps its identity through placing, throwing, landing and picking back up',()=>{
  const {world,p,s}=entry(),tree=fruitTrees[0],fruit=ripe(tree)[0],food=s.stock.food
  moveZone(world.player,'yard',treeStand(tree,fruit),0)
  assert.ok(pickFruit(s,p,fruit.id).ok)
  const apple=p.heldPlant,held=heldForPlacement(s.life,p)
  assert.equal(bitePlant(s,p,held.id).portion,2/3)
  const spot={zone:'yard',x:tree.x+150,y:tree.y+52}
  const land={...spot,x:spot.x+40}
  moveZone(world.player,'yard',placementStand(p,spot),0)
  assert.ok(setDown(s,p,held,spot))
  assert.ok(!p.heldPlant)
  assert.ok(retrieve(s,p,s.life.placed[held.id]))
  assert.equal(p.heldPlant,apple)
  assert.ok(throwHeld(s,p,held,land))
  moveZone(world.player,'yard',placementStand(p,land),0)
  const thrown=s.life.placed[held.id]
  assert.ok(!retrieve(s,p,thrown))
  advanceFlights(s.life,1)
  assert.ok(retrieve(s,p,thrown))
  assert.equal(p.heldPlant,apple)
  assert.equal(p.heldPlant.portion,2/3)
  assert.equal(s.stock.food,food)
  assert.ok(!s.life.placed[held.id])
})

test('one cherry in a pair can ripen first, and cutting blocks fruit until regrowth',()=>{
  const {s,p,world}=entry()
  const tree=fruitTrees.find(t=>t.species==='cherry')
  const [f,other]=tree.fruit
  assert.equal(f.anchor,other.anchor)
  moveZone(world.player,'yard',treeStand(tree,other),0)
  assert.equal(pickFruit(s,p,other.id).stage,'overripe')
  assert.equal(p.heldPlant.stage,'overripe')
  assert.equal(p.heldPlant.radius,other.size*.97)
  assert.equal(p.heldPlant.toxic,false)
  assert.equal(fruitStage(s.life,1,f),'ripe')
  const green=tree.fruit.find(f=>fruitStage(s.life,1,f)==='green')
  assert.equal(pickFruit(s,p,green.id).reason,'green')
  const beyond=tree.fruit.find(f=>Math.hypot(f.dx,f.dz)>92&&fruitStage(s.life,1,f)==='ripe')
  const [x,y]=treeStand(tree,beyond)
  const opposite={...p,x:2*tree.x-x,y:2*tree.y-y,climbing:tree.id}
  assert.equal(pickFruit(s,opposite,beyond.id).reason,'far')
  s.life.timber={cuts:{[tree.id]:1}}
  assert.equal(pickFruit(s,p,f.id).reason,'gone')
  assert.equal(fruitStage(s.life,57,f),'gone')
  assert.equal(fruitReachedAfterGrowth(s.life,p,f),true)
  assert.equal(p.heldPlant.sourceId,other.id)
  assert.deepEqual(Object.keys(s.life.orchard.picked),[other.id])
})

function fruitReachedAfterGrowth(life,p,f){
  return fruitReach(life,p,f,101)==='ready'&&fruitStage(life,101,f)==='ripe'
}
