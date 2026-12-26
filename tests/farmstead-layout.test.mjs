import test from 'node:test'
import assert from 'node:assert/strict'
import {atBarn,atPen,byre,hayBarn,farmTrees,siloBase,granary} from '../src/core/estate-layout.js'
import {sites,siteAt,door,gate,yard} from '../src/core/grounds.js'
import {plan} from '../src/core/navigation.js'
import {depth,forestTrees} from '../src/core/country-space.js'
import {perimeter} from '../src/core/property-line.js'
import {groundPoint} from '../src/core/property-space.js'
import {manorCamera,minEstateScale} from '../src/render/manor-camera.js'
import {W,H} from '../src/render/lens.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'

const distance=([x,y],[u,v])=>Math.hypot(x-u,(y-v)/depth)
const boundary=plan(perimeter,[])
const sill=atBarn(0,0)
test('扩栏前保存在外林的人仍从院外返回，原装卸点和新站位不漂移',()=>{
  const world=newHousehold(0),state=estate(world)
  initLife(state,world)
  const save=checkpoint(state,world,{box:{},soup:{}},{})
  for(const [x,y] of [[2960,-968],[-1712,990],[550,2300],[955,284],[1188,370],sites.barn.at,sites.pen.at]){
    const previous=JSON.parse(JSON.stringify(save))
    delete previous.woodland
    Object.assign(previous.hero,{x,y,zone:'yard'})
    Object.assign(previous.activities.dad,{x,y,zone:'yard',daily:true})
    const restored=restoreWorld(previous)
    for(const actor of [restored.player,restored.people.dad]){
      const at=[actor.person.x,actor.person.y]
      if(x<-1710||y<-966||y>2290)assert.ok(!boundary.walkable(at),'former woodland restored inside the fence')
      else assert.deepEqual(at,[x,y])
      assert.ok(yard.walkable(at))
      assert.ok(yard.route(at,door.yard)?.length)
    }
    if(yard.walkable([x,y])){
      Object.assign(save.hero,{x,y,zone:'yard'})
      const p=restoreWorld(save).player.person
      assert.deepEqual([p.x,p.y],[x,y])
    }
  }
})

test('旧档落在新增树根时仍在院外，重新连接相机后可以平移回到原位',()=>{
  const world=newHousehold(0),state=estate(world)
  initLife(state,world)
  const saved=checkpoint(state,world,{box:{},soup:{}},{})
  delete saved.estate.life.timber
  const tree=forestTrees(-24000,-16500,-21000,-15100).find(t=>!t.stump)
  Object.assign(saved.hero,{zone:'yard',x:tree.x,y:tree.y})
  const p=restoreWorld(saved).player.person,at=[p.x,p.y]
  assert.ok(yard.walkable(at)&&!boundary.walkable(at))
  assert.ok(distance(at,[tree.x,tree.y])<=tree.radius+28)
  assert.deepEqual(yard.route(at,door.yard).at(-1),door.yard)
  const camera=manorCamera()
  camera.connect(p)
  const {yard:f}=camera.frame()
  assert.ok(f.x+p.x*f.scale>0&&f.x+p.x*f.scale<W)
  assert.ok(f.y+p.y*f.scale>0&&f.y+p.y*f.scale<H)
  const u=W*.26,v=H*.71
  const before=camera.point(u,v)
  camera.zoom(.01,u,v)
  assert.equal(camera.frame().scale,1.56)
  assert.ok(distance(before,camera.point(u,v))<1e-6)
  camera.pan(530,-15)
  assert.ok(distance(before,camera.point(u+530,v-15))<1e-6)
  camera.homestead()
  assert.deepEqual(camera.frame().yard,f)
  camera.cut('lodge')
  assert.deepEqual(camera.frame().yard,f)
})

test('主屋与生产区之间留出草场，屋面、筒仓和树冠退让外栏',()=>{
  const {width,length,bay}=hayBarn
  assert.ok(distance(door.yard,sill)>2500)
  assert.ok(distance(sites.well.at,sill)>1800)
  for(const [x,y,r] of [[...siloBase,granary.r],...farmTrees.map(t=>[t.x,t.y,t.scale*410]),
    [...atPen(0,0),240],...[-width/2,width/2+bay].flatMap(u=>[-length,0].map(v=>[...atBarn(u,v),55]))]){
    for(let i=0;i<16;i++){
      const t=i*Math.PI/8
      assert.ok(boundary.walkable([x+Math.cos(t)*(r+220),y+Math.sin(t)*(r+220)*depth]))
    }
  }
  assert.equal(yard.walkable(sill),true)
  assert.equal(yard.walkable(atBarn(hayBarn.opening/2+20,0)),false)
  assert.equal(yard.walkable(atPen(0,0)),false)
  for(const t of farmTrees)assert.ok(distance([t.x,t.y],yard.nearest([t.x,t.y]))>70)
})

test('旋转的谷仓与牛棚共用投影、站位和朝向，旧仓位还给草场',()=>{
  const camera=manorCamera()
  camera.connect({zone:'yard',x:door.yard[0],y:door.yard[1]})
  camera.homestead()
  camera.zoom(.1,W*.85,H*.41)
  const start=camera.frame().yard
  assert.equal(start.scale,minEstateScale)
  assert.ok(start.x+sites.barn.iconAt[0]*start.scale>W)
  const [x,y]=sites.barn.iconAt.map((v,i)=>(v+sites.pen.iconAt[i])/2)
  const dx=W/2-(start.x+x*start.scale),dy=H/2-(start.y+y*start.scale)
  const drags=Math.ceil(Math.max(Math.abs(dx)/(.65*W),Math.abs(dy)/(.55*H)))
  assert.ok(drags>1)
  for(let i=0;i<drags;i++)camera.pan(dx/drags,dy/drags)
  const f=camera.frame(),v=f.yard
  for(const [id,building] of [['barn',hayBarn],['pen',byre]]){
    const site=sites[id], [x,y]=site.iconAt
    const u=v.x+x*v.scale,w=v.y+y*v.scale
    assert.ok(u>0&&u<W&&w>0&&w<H)
    const hit=groundPoint(f,u,w)
    assert.equal(hit.zone,'yard')
    assert.equal(siteAt(hit.zone,...hit.local),id)
    const heading=Math.atan2((building.y-site.at[1])/depth,building.x-site.at[0])
    assert.ok(Math.cos(heading-site.face)>.93)
  }
  for(const u of [-355,0,355]){
    const [x,y]=atBarn(u,0)
    assert.equal(siteAt('yard',x,y-205),'barn')
    assert.notEqual(siteAt('yard',x,y+43),'barn')
  }
  for(const old of [[955,193],[1350,267]])assert.equal(siteAt('yard',...old),undefined)
})

test('井、装卸区、饲槽和登记台经院内道路互通，途中不会穿栏',()=>{
  const stops=[door.yard,sites.well.at,sites.barn.at,sites.pen.at,gate]
  for(const a of stops)for(const b of stops){
    if(a===b)continue
    const path=yard.route(a,b)
    assert.deepEqual(path?.at(-1),b)
    let prev=a
    for(const step of path){
      assert.ok(yard.clear(prev,step)&&boundary.clear(prev,step),prev+' to '+step)
      prev=step
    }
  }
})
