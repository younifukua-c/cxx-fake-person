import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {groundLeaves,leafLifetime,leavesNear,moveLeaf,placeLeaf,settleLeaves,takeLeaf} from '../src/core/leaf-litter.js'
import {leafSites} from '../src/core/leaf-sites.js'
import {fruitTrees} from '../src/core/orchard.js'
import {depth} from '../src/core/country-space.js'
import {estateTrees} from '../src/core/woodland.js'
import {setEnvironment} from '../src/core/environment-preview.js'
registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {fallenLeaves,carryLeaf}=await import('../src/render/fallen-leaves.js')
const {forestSpecimens}=await import('../src/render/forest-specimens.js')

const first=fruitTrees[0],x=first.x,y=first.y
const cloud=(loss=0)=>({loss,cycle:.173,yellow:.86,dx:1,dz:0,wind:.62})
const begin=()=>({seed:18,day:2,minute:0,life:{season:'summer'}})
const locate=(s,o)=>leavesNear(s,o.x,o.y,1).find(v=>v.id===o.id)
const reload=s=>JSON.parse(JSON.stringify(s))

test('枝头到地面的叶子只有一个身份，落地前不可捡，扫动、读档与捡放不刷新四天寿命',()=>{
  leafSites(first.id,[[12,310,8,14]])
  const s=begin()
  settleLeaves(s,0,cloud())
  assert.deepEqual(leavesNear(s,x,y,300),[])
  s.minute=1
  const l=settleLeaves(s,.1,cloud(1))
  const [air]=groundLeaves(s.life,x,y,320,l.clock,true)
  assert.equal(air.flight.x,x+12)
  assert.equal(air.flight.y,y+8*depth)
  assert.equal(air.flight.h,310)
  assert.equal(locate(s,air),undefined)
  const next=reload(s)
  settleLeaves(next,7,{...cloud(1),dx:-1})
  const landed=locate(next,air)
  assert.equal(landed.x,air.x)
  assert.equal(landed.y,air.y)
  assert.ok(moveLeaf(next,landed,x+2,y+18))
  assert.equal(locate(next,landed),undefined)
  const pile=locate(next,{id:landed.id,x:x+2,y:y+18})
  assert.equal(pile.born,landed.born)
  assert.ok(takeLeaf(next,pile))
  assert.ok(!takeLeaf(next,pile))
  assert.ok(placeLeaf(next,pile,x,y))
  assert.ok(!placeLeaf(next,pile,x,y))
  const saved=reload(next),point={id:landed.id,x,y}
  for(let hour=1;hour<96;hour++){
    saved.day=2+Math.floor(hour/24)
    saved.minute=hour%24*60+1
    settleLeaves(saved,0,cloud(1))
    const item=locate(saved,point)
    assert.equal(item.age,hour*60/leafLifetime)
    assert.equal(item.born,landed.born)
  }
  saved.day=6;saved.minute=1
  settleLeaves(saved,0,cloud(1))
  assert.equal(locate(saved,point),undefined)
  assert.equal(saved.life.litter.intervals.length,0)
  assert.deepEqual(saved.life.litter.edits,{})
})

test('跨过八小时的雨风与逐分钟推进落点、时刻相同，环境滑杆不污染正篇',()=>{
  const slow=begin()
  slow.life.season='autumn'
  const fast=reload(slow)
  settleLeaves(slow)
  settleLeaves(fast)
  setEnvironment(fast,'loss',1)
  for(let i=1;i<=480;i++){slow.minute=i;settleLeaves(slow,1)}
  fast.minute=480
  settleLeaves(fast)
  const events=s=>s.life.litter.intervals.map(a=>a.filter((v,k)=>k!==7))
  assert.ok(events(fast).length>40)
  assert.deepEqual(events(fast),events(slow))
  assert.deepEqual(leavesNear(fast,x,y,300),leavesNear(slow,x,y,300))
})

test('旧落叶不随树苗继续长大而平移，砍伐和下一轮落叶保留历史身份',()=>{
  const tree=estateTrees.find(t=>t.kind==='birch'&&!t.stump)
  leafSites(tree.kind,[[0,590,12,25]])
  const s=begin()
  s.day=10
  const l=s.life,id=tree.id
  l.timber={cuts:{[id]:1}}
  l.canopyMoisture={hour:228,bonus:.15}
  s.minute=720
  settleLeaves(s,0,cloud())
  settleLeaves(s,1,cloud(1))
  settleLeaves(s,9,cloud(1))
  const hit=()=>leavesNear(s,tree.x,tree.y,250).filter(v=>v.id.startsWith(id+'/'))
  const [old]=hit()
  assert.ok(old)
  s.minute=1320
  l.canopyMoisture={hour:238,bonus:.25}
  settleLeaves(s,0,cloud())
  assert.equal(hit()[0].x,old.x)
  settleLeaves(s,0,cloud(1))
  settleLeaves(s,8,cloud(1))
  assert.equal(new Set(hit().map(v=>v.id)).size,2)
  const fresh=begin()
  settleLeaves(fresh,0,cloud())
  settleLeaves(fresh,.1,cloud(1))
  settleLeaves(fresh,8,cloud(1))
  const before=leavesNear(fresh,tree.x,tree.y,800)
  fresh.life.timber={cuts:{[id]:2},planted:{[id]:{at:1443,cut:2}}}
  assert.deepEqual(leavesNear(fresh,tree.x,tree.y,800),before)
})

test('强风从高榆树外梢带走的远叶，在落点和在整树范围内查到的是同一片',()=>{
  const tree=estateTrees.find(t=>t.kind==='elm')
  leafSites(tree.id,Array.from({length:25},(_,i)=>[195+i,725-i,5,22,i,7,9]))
  const s=begin(),gust={...cloud(1),wind:1}
  settleLeaves(s,0,cloud())
  settleLeaves(s,.2,gust)
  settleLeaves(s,8,gust)
  const far=leavesNear(s,tree.x,tree.y,1100).find(v=>v.id.startsWith(tree.id+'/')&&v.x-tree.x>780)
  assert.ok(far)
  assert.equal(locate(s,far)?.id,far.id)
  assert.ok(takeLeaf(s,far))
  assert.ok(!locate(s,far))
  leafSites(tree.id,[])
})

test('三维叶柄注册、飞行、堆扫插值与手边实物共用扫描叶片，落地后贴在实测位置',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const surfaces=Object.fromEntries(['fir','wood','bark','litter'].map(id=>[id,new T.MeshStandardMaterial({map:new T.Texture()})]))
  const yard=new T.Group(),scene=new T.Scene(),tree=new T.Group()
  scene.add(yard);yard.add(tree);tree.name=first.label
  const a={scene,surfaces,farmElms:[new T.Group(),new T.Group()]}
  const material=new T.MeshStandardMaterial()
  material.userData.deciduous='orchard'
  const live=new T.InstancedMesh(new T.BoxGeometry(),material,1)
  live.setMatrixAt(0,new T.Matrix4().makeScale(8,14,14).setPosition(12,310,8))
  tree.add(live)
  const step=fallenLeaves(a,yard),s=begin(),p={}
  const update=()=>step(s.life,p,x,y,2,true)
  const matrix=new T.Matrix4()
  settleLeaves(s,0,cloud())
  update()
  const state=settleLeaves(s,.1,cloud(.045))
  if(!state.intervals.length)assert.fail('no release front')
  settleLeaves(s,.1,cloud(1))
  update()
  const [air]=groundLeaves(s.life,x,y,450,state.clock,true).filter(v=>v.id.startsWith(first.id+'/'))
  const m=yard.getObjectByName('Orchard and forest floor').children.find(v=>v.userData.leafIds.includes(air.id))
  const at=()=>{m.getMatrixAt(m.userData.leafIds.indexOf(air.id),matrix);return matrix.elements}
  assert.ok(at()[13]>265)
  assert.ok(forestSpecimens(a).maple.parts[1][0].attributes.leafBase.count>100)
  settleLeaves(s,9,cloud(1))
  update()
  const item=locate(s,air)
  assert.ok(Math.abs(at()[12]-item.x)<.001)
  assert.ok(at()[13]>-3&&at()[13]<-2,'the leaf rests above the orchard soil at -3')
  const move={item,x:item.x+40,y:item.y}
  p.active={started:true,duration:1,floorTool:{leafSweep:{moves:[move]}}}
  p.phase=.5;update()
  assert.ok(at()[12]>item.x&&at()[12]<move.x)
  delete p.active
  update()
  assert.ok(Math.abs(at()[12]-item.x)<.001)
  assert.ok(takeLeaf(s,item))
  p.heldLeaf=item;update()
  assert.ok(!m.userData.leafIds.includes(item.id))
  const hand=scene.getObjectByName('house item leaf')
  carryLeaf(scene,{root:new T.Group()},p,()=>{})
  assert.ok(hand.visible)
  assert.equal(hand.children[0].material,m.material)
  assert.equal(hand.children[0].geometry,m.geometry)
  assert.equal(hand.scale.x,item.size)
  update()
  assert.ok(!hand.visible)
})
