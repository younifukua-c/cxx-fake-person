import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {craftSpot,shapeBranch,whittledTool,canShape,facets} from '../src/core/branch-craft.js'
import {finishChore} from '../src/core/yard-work.js'
import {spearImpact,troutAt,shaftLength} from '../src/core/river.js'
import {branchLine,branchLocation,sling} from '../src/render/branch-motion.js'
import {rackAt} from '../src/render/river-camera.js'
import {fishingPose} from '../src/render/fishing-motion.js'

function start(){
  const w=newHousehold(3),s=estate(w)
  initLife(s,w)
  moveZone(w.player,'yard',craftSpot,Math.PI/2)
  return {s,w,p:w.player.person}
}
function resume({s,w}){
  const data=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const world=restoreWorld(data)
  return {s:data.estate,w:world,p:world.player.person}
}
const middle=([a,b])=>a.map((x,i)=>(x+b[i])*.5)
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
test('lifting and cutting are directional, local and persistent, even after interrupting',()=>{
  let {s,w,p}=resume(start())
  const loose=middle(branchLine(s.life,p))
  assert.equal(rackAt(...loose,p,s.life),'sapling')
  for(const bad of [[0,0],[0,80],[43,-42],[0,-16]])assert.equal(shapeBranch(s.life,p,-1,bad),false)
  for(const attrs of [{walking:true},{cupId:'cup'},{serving:true},{zone:'hall'},{x:p.x-70}]){
    assert.ok(!canShape(s.life,{...p,...attrs}))
  }
  assert.ok(shapeBranch(s.life,p,-1,[0,-50]))
  assert.ok(!shapeBranch(s.life,p,-1,[0,-50]))
  assert.equal(rackAt(...loose,p,s.life),null)
  assert.ok(!shapeBranch(s.life,p,0,[-50,0]))
  assert.ok(!shapeBranch(s.life,p,0,[38,-60]))
  assert.ok(shapeBranch(s.life,p,0,[36,3]))
  assert.equal(whittledTool(s.life,p),null)
  p.fishing={craft:true,stroke:.82}
  ;({s,w,p}=resume({s,w}))
  assert.equal(p.fishing,undefined)
  assert.equal(s.life.sapling.cuts,1)
  for(let i=1;i<facets;i++){
    assert.ok(!shapeBranch(s.life,{...p,id:'other'},i,[38,0]))
    assert.ok(shapeBranch(s.life,p,i,[38,0]))
    assert.ok(!shapeBranch(s.life,p,i,[38,0]))
  }
  assert.ok(!canShape(s.life,p))
  moveZone(w.player,'yard',sites.fishing.at,-Math.PI/2)
  ;({s,w,p}=resume({s,w}))
  const carried=middle(branchLine(s.life,p))
  assert.equal(rackAt(...carried,p,s.life),'sapling')
  const tool=whittledTool(s.life,p)
  assert.equal(tool.source,'sapling')
  assert.equal(whittledTool(s.life,{id:'other'}),null)
  const strike={tool,hit:troutAt(3),pull:1}
  spearImpact(strike,3)
  assert.ok(strike.caught)
  const other=start()
  moveZone(other.w.player,'yard',sites.fishing.at,-Math.PI/2)
  assert.ok(!finishChore(other.s,other.w,other.p,'spear',other.s.day,strike))
  const food=s.stock.food
  assert.ok(finishChore(s,w,p,'spear',s.day,strike))
  assert.ok(!finishChore(s,w,p,'spear',s.day,strike))
  assert.equal(s.stock.food,food+2)
  assert.deepEqual(whittledTool(s.life,p),tool)
})

test('one physical stem stays rigid from the ground through the sling to the fishing grip',()=>{
  const {s,w,p}=start()
  const pose=()=>fishingPose(p)
  const floor=branchLocation(s.life,p)
  p.fishing={craft:true,cuts:-1,stroke:0,elapsed:1,stow:0}
  assert.ok(distance(pose().center,floor.center)<.001)
  p.fishing.stroke=1
  const raised=pose()
  p.fishing={craft:true,cuts:0,stroke:0,elapsed:1,stow:0}
  assert.ok(distance(pose().center,raised.center)<.001)
  for(let j=0;j<=10;j++){
    p.fishing.stroke=j/10
    const {right,left}=pose()
    assert.ok(right[0]<0&&left[0]>0,'bracing and cutting wrists must stay uncrossed')
    assert.ok(left[1]-right[1]>=26,'leave the length of the blade visible above the branch')
  }
  p.fishing.stroke=0
  for(let j=0;j<=40;j++){
    p.fishing.stow=j/40
    assert.ok(Math.abs(Math.hypot(...pose().axis)-1)<.0001)
  }
  assert.ok(distance(pose().center,sling(p).center)<.001)
  moveZone(w.player,'yard',sites.fishing.at,-Math.PI/2)
  p.fishing={tool:{source:'sapling'},elapsed:0,pull:.6}
  assert.ok(distance(pose().center,sling(p).center)<.001)
  for(let j=0;j<=50;j++){
    p.fishing.elapsed=j/100
    const {axis,tip,center}=pose()
    assert.ok(Math.abs(Math.hypot(...axis)-1)<.0001)
    assert.ok(Math.abs(distance(tip,center)-shaftLength)<.001)
  }
})
