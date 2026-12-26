import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceRoots,roots,setMoisture} from '../src/core/orchard-care.js'
import {fruitStage,fruitTrees,treeStand} from '../src/core/orchard.js'
import {treeAction,finishTreeAction} from '../src/core/tree-work.js'
import {parameterRows,editParameter} from '../src/core/estate-controls.js'

const tree=fruitTrees[0]
function home(){
  const cup={id:'cup1',place:'hand',holder:'test',ml:300}
  const s={day:1,life:{drinking:{cups:[cup]}}}
  const [x,y]=treeStand(tree)
  return {s,cup,p:{id:'test',x,y,zone:'yard',cupId:cup.id},hit:{tree,growth:1}}
}
test('root zones use the real day, retain rain, and stay distinct between varieties',()=>{
  const a={},b={}
  assert.equal(roots(a,tree.id).moisture,72)
  assert.deepEqual(a,{})
  for(const life of [a,b])advanceRoots(life,1,0,1)
  for(let day=2;day<=5;day++)advanceRoots(a,day,0,1)
  advanceRoots(b,5,0,1)
  assert.deepEqual(a,b)
  assert.notEqual(roots(a,'peach').moisture,roots(a,'bartlett').moisture)
  const copy=structuredClone(b)
  advanceRoots(b,5,0,100)
  assert.deepEqual(b,copy)
  advanceRoots(b,5,1,20)
  assert.ok(roots(b,tree.id).moisture>roots(a,tree.id).moisture)
})

test('sustained drought reduces fruit set and does not undo a prior harvest on recovery',()=>{
  const life={}
  setMoisture(life,tree.id,1,0)
  advanceRoots(life,3,0,1)
  const lost=tree.fruit.find(f=>fruitStage(life,3,f)==='gone'&&fruitStage({},3,f)!=='gone')
  assert.ok(lost)
  advanceRoots(life,3,1,240)
  assert.equal(fruitStage(life,3,lost),'gone')
  advanceRoots(life,4,0,1)
  assert.equal(fruitStage(life,4,lost),fruitStage({},4,lost))
  life.orchard={picked:{[lost.id]:4}}
  assert.equal(fruitStage(life,4,lost),'picked')
})

test('pour the held cup only at the intended roots, leaving excess water in hand',()=>{
  const {s,p,hit,cup}=home()
  assert.ok(editParameter(s,p,[],'scene','root:'+tree.id,99))
  const action=treeAction(s,p,hit)
  assert.equal(action.ml,100)
  assert.equal(cup.ml,300)
  assert.equal(finishTreeAction(s,p,hit,action,2),undefined)
  assert.equal(finishTreeAction(s,{...p,x:p.x+400},hit,action,1),undefined)
  assert.equal(finishTreeAction(s,p,{...hit,tree:fruitTrees[1]},action,1),undefined)
  assert.equal(finishTreeAction(s,{...p,cupId:'other'},hit,action,1),undefined)
  assert.equal(cup.ml,300)
  assert.deepEqual(finishTreeAction(s,p,hit,action,1),{ml:100})
  assert.equal(cup.ml,200)
  assert.equal(treeAction(s,p,hit).error,'soaked')
  assert.equal(roots(s.life,fruitTrees[1].id).moisture,72)
  assert.equal(parameterRows(s,p,[],'scene').filter(f=>f.key.startsWith('root:')).length,6)
  advanceRoots(s.life,2,0,1)
  assert.equal(finishTreeAction(s,p,hit,action,1),undefined)
  assert.equal(cup.ml,200)
})

test('a cup near the canopy or a fruit cannot pour, harvest or fell a tree by mistake',()=>{
  const {s,p,hit,cup}=home()
  for(const extra of [{crown:true},{fruit:tree.fruit[0]},{growth:0}]){
    assert.equal(treeAction(s,p,{...hit,...extra}).error,'busy')
  }
  const action=treeAction(s,p,hit)
  assert.equal(finishTreeAction(s,p,hit,action,1).ml,300)
  assert.equal(cup.ml,0)
  assert.equal(cup.holder,p.id)
  assert.equal(roots(s.life,tree.id).moisture,75)
})
