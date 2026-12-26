import test from 'node:test'
import assert from 'node:assert/strict'
import {depth,cellSize,forestTrees,survey} from '../src/core/country-space.js'
import {door,yard} from '../src/core/grounds.js'
import {canFell} from '../src/core/timber.js'

const near=forestTrees(-2400,survey.south,14700,survey.south+3500*depth)
const far=forestTrees(-2400,survey.south+300000*depth,14700,survey.south+303500*depth)

test('mixed forest thickens beyond the logged edge and keeps stable tree IDs across windows',()=>{
  assert.deepEqual(forestTrees(survey.west,survey.north,survey.east,survey.south),[])
  assert.ok(far.length>near.length*1.8)
  assert.ok(near.filter(t=>t.stump).length>5)
  assert.ok(far.filter(t=>t.stump).length<near.filter(t=>t.stump).length)
  assert.deepEqual(new Set(far.map(t=>t.kind)),new Set(['cedar','pine','oak','maple','birch']))
  const all=[...near,...far]
  assert.equal(new Set(all.map(t=>t.id)).size,all.length)
  for(const t of all){
    assert.deepEqual(forestTrees(t.x-1,t.y-1,t.x+1,t.y+1),[t])
  }
})

test('individual stumps and trunks block their own roots, leaving a reachable axe stance',()=>{
  const state={life:{timber:{axe:true}},day:1,people:{zhou:{energy:55}}}
  for(const tree of [...near,...far]){
    const {x,y,radius,stump}=tree
    assert.ok(!yard.walkable([x,y]))
    const reach=radius+45
    for(const [u,v] of [[x-reach,y],[x+reach,y],[x,y-reach*depth],[x,y+reach*depth]]){
      assert.ok(yard.walkable([u,v]),tree.id)
      assert.equal(!canFell(state,{zone:'yard',id:'zhou',x:u,y:v},tree),!stump)
    }
    assert.ok(!yard.clear([x-reach,y],[x+reach,y]))
    let prev=[x-reach,y]
    const goal=[x+reach,y]
    for(const step of yard.route(prev,goal)){
      assert.ok(yard.clear(prev,step))
      assert.ok(Math.hypot(x-step[0],(y-step[1])/depth)<cellSize)
      prev=step
    }
    assert.deepEqual(prev,goal)
  }
})

test('the nearest grove beyond the gate is reachable from home, including the last step to the trunk',()=>{
  const trees=forestTrees(900,survey.south,2600,survey.south+590)
  assert.ok(trees.some(t=>t.stump)&&trees.some(t=>!t.stump))
  for(const t of trees){
    const goal=[t.x+t.radius+45,t.y]
    let prev=door.yard
    for(const step of yard.route(prev,goal)){
      assert.ok(yard.clear(prev,step))
      prev=step
    }
    assert.deepEqual(prev,goal)
  }
})
