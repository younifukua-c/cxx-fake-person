import test from 'node:test'
import assert from 'node:assert/strict'
import {door,yard,sites} from '../src/core/grounds.js'
import {depth} from '../src/core/country-space.js'
import {atPen} from '../src/core/estate-layout.js'
import {riverX} from '../src/core/valley-space.js'
import {estateTrees,axeRack,axeStand} from '../src/core/woodland.js'
import {treeApproach} from '../src/core/tree-work.js'
import {canFell} from '../src/core/timber.js'

function walk(start,goal){
  const steps=yard.route(start,goal)
  assert.deepEqual(steps.at(-1),goal)
  let previous=start
  for(const step of steps){
    assert.ok(yard.clear(previous,step),previous+' to '+step)
    previous=step
  }
  return steps
}

test('从家门能走到每棵树的实际挥斧点，不能穿过树干或树桩',()=>{
  const state={life:{timber:{axe:true}},day:365,people:{zhou:{energy:75}}}
  const player={zone:'yard',id:'zhou',x:door.yard[0],y:door.yard[1]}
  assert.ok(estateTrees.length>400)
  for(const tree of estateTrees){
    const {x,y,clearance,id}=tree
    assert.ok(!yard.walkable([x,y]),id)
    const [u,v]=yard.nearest([x,y])
    assert.ok(yard.walkable([u,v])&&Math.hypot(x-u,(y-v)/depth)>=clearance-.001,id)
    const goal=treeApproach(player,{tree},yard)
    walk(door.yard,goal)
    assert.equal(canFell(state,{...player,x:goal[0],y:goal[1]},tree),undefined,id)
  }
})

test('绕过斧架和牛栏，到牧场榆树要走两个门柱之间',()=>{
  assert.ok(!yard.walkable(axeRack))
  walk(sites.barn.at,axeStand)
  walk(axeStand,sites.pen.at)
  const rails=[atPen(-265,-265),[3560,-90],[3780,-183],[3946,-462],[4537,-667],
    [4817,-504],[4725,103],[4620,118],[4380,147],atPen(265,145)]
  for(let i=1;i<rails.length;i++){
    const [x,y]=rails[i-1],[u,v]=rails[i]
    if(i===8){
      assert.ok(yard.walkable([(x+u)/2,(y+v)/2]))
      continue
    }
    for(let j=0;j<=40;j++)assert.ok(!yard.walkable([x+(u-x)*j/40,y+(v-y)*j/40]))
  }
  const elm=estateTrees.find(t=>t.elm===1)
  const steps=walk(axeStand,[elm.x,elm.y+120*depth])
  assert.ok(steps.some(([x,y])=>x>4380&&x<4620&&y>90&&y<184))
})

test('翻过溪谷两道山脊必须先过桥，不能横穿水面',()=>{
  const crest=[riverX(2420),-720],east=[riverX(4230),-720]
  assert.ok(!yard.clear(sites.fishing.at,crest))
  assert.ok(!yard.walkable([riverX(2740),825]))
  const steps=walk(sites.woodlot.at,crest)
  assert.ok(steps.some(([x,y])=>x>=riverX(3042)&&x<=riverX(3158)&&y>740&&y<960))
  walk(crest,east)
  walk(east,door.yard)
})
