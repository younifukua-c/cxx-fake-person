import test from 'node:test'
import assert from 'node:assert/strict'
import {sites,siteAt,yard} from '../src/core/grounds.js'
import {covered} from '../src/core/home-gear.js'
import {atPrivy,privyBoundary,privyExit,privyLine} from '../src/core/outhouse.js'
import {depth} from '../src/core/country-space.js'
import {groundRise} from '../src/core/terrain.js'
import {perimeter} from '../src/core/property-line.js'
import {plan} from '../src/core/navigation.js'
import {wildflowers} from '../src/core/wildflowers.js'
import {estateTrees} from '../src/core/woodland.js'

const gap=([x,y],[u,v])=>Math.hypot(x-u,(y-v)/depth)
function route(a,b){
  const path=yard.route(a,b)
  assert.deepEqual(path.at(-1),b)
  for(const step of path){
    assert.ok(yard.clear(a,step))
    a=step
  }
}

test('外厕在屋西侧院墙内，和井分开，棚体挡脚，屋顶和交互随门位，旧位置没有残留',()=>{
  const inside=plan(perimeter,[])
  const {at,iconAt}=sites.shed
  assert.ok(at[0]<0&&gap(at,sites.well.at)>1750)
  for(const corner of privyBoundary){
    assert.ok(inside.walkable(corner))
    assert.equal(groundRise(...corner),0)
  }
  assert.equal(siteAt('yard',...iconAt),'shed')
  assert.equal(siteAt('yard',121,455),undefined)
  assert.equal(siteAt('yard',...at),undefined)
  const [x,y]=atPrivy(0,-83)
  assert.ok(!yard.walkable([x,y]))
  assert.ok(covered({x,y,zone:'yard'}))
  assert.ok(!covered({x:137,y:513,zone:'yard'}))
  assert.ok(yard.walkable([169,551]))
})

test('入口、灯开关、等候和离开位置不重叠，门廊、井、菜畦、谷仓和铁门可双向绕行',()=>{
  const points=[sites.shed.at,...privyLine,privyExit]
  for(const [index,point] of points.entries()){
    assert.ok(yard.walkable(point))
    for(const other of points.slice(index+1))assert.ok(gap(point,other)>72)
    route(sites.home.at,point)
    route(point,sites.shed.at)
  }
  route(sites.home.at,atPrivy(56,77))
  for(const id of ['home','well','garden','barn','gate']){
    route(sites[id].at,sites.shed.at)
    route(sites.shed.at,sites[id].at)
  }
  const before=atPrivy(-180,-80),after=atPrivy(180,-80)
  assert.ok(!yard.clear(before,after))
  route(before,after)
})

test('西边林下雏菊的根和花朵均可点到，排队与棚边净空不占原有花木',()=>{
  const {x,y,height}=wildflowers.find(f=>f.id==='daisy-grove')
  const at=[x,y]
  assert.ok(yard.walkable(at))
  assert.equal(siteAt('yard',x,y),undefined)
  assert.equal(siteAt('yard',x,y-height*Math.sqrt(1-depth*depth)),undefined)
  route(sites.home.at,at)
  route(at,sites.shed.at)
  for(const point of privyLine)assert.ok(gap(point,at)>48)
  const boundary=plan(privyBoundary,[])
  for(const tree of estateTrees){
    if(Math.abs(tree.x-x)>500||Math.abs(tree.y-y)>300)continue
    const trunk=[tree.x,tree.y]
    assert.ok(gap(boundary.nearest(trunk),trunk)>tree.clearance,tree.id)
  }
})
