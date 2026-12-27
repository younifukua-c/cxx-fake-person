import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {actorScale} from '../src/core/gait.js'
import {estate} from '../src/core/estate.js'
import {newHousehold} from '../src/core/household.js'
import {initLife} from '../src/core/daily-life.js'
import {axeRack,axeStand,estateTrees} from '../src/core/woodland.js'
import {treeDistance,storeAxe} from '../src/core/timber.js'
import {moveZone,yard} from '../src/core/grounds.js'
import {treeAction,treeApproach,treeAt,finishTreeAction} from '../src/core/tree-work.js'
import {advanceClimb,climbRadius} from '../src/core/tree-climb.js'
import {fruitTrees} from '../src/core/orchard.js'
import {treeChoices,treeWork} from '../src/ui/tree-work.js'
import {walkingKeys} from '../src/ui/walking-keys.js'
import {depth} from '../src/core/country-space.js'
import {turnPlane,planPoint} from '../src/core/plan-angle.js'
import {manorCamera} from '../src/render/manor-camera.js'
import {H} from '../src/render/lens.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {harvestLift}=await import('../src/render/harvest-motion.js')
const {socket}=await import('../src/render/arm-reach.js')
const {registerStem,stemAt}=await import('../src/render/climb-surface.js')
const {fieldAxe}=await import('../src/render/estate-field-axe.js')
const tree=estateTrees.find(t=>t.kind==='oak'&&!t.stump&&t.height>520)
const hit={tree,growth:1}
const dt=1/60

function scene(save=()=>{}){
  const world=newHousehold(0),s=estate(world),p=world.player.person
  initLife(s,world)
  const at=treeApproach(p,{...hit,climb:true},yard)
  moveZone(world.player,'yard',at,Math.PI/2)
  world.player.tick(dt)
  s.weather={id:'clear'}
  const work=treeWork(s,world.player,{clear(){},stowCamera:()=>true,save})
  return {world,s,p,work,stats:s.people[p.id]}
}

test('树干从不代取斧或自动开砍，搁下后架上没有第二柄',()=>{
  const {p,s,world}=scene()
  let action
  const choose=tree=>treeChoices(s,p,{tree,growth:1},hit=>{action=hit})
  for(const t of [tree,...fruitTrees]){
    assert.deepEqual(choose(t).map(r=>r.id),['climb'])
    storeAxe(s.life,true)
    const rows=choose(t)
    assert.deepEqual(rows.map(r=>r.id),['climb','fell'])
    rows[0].run()
    assert.ok(action.climb&&!action.cut)
    rows[1].run()
    assert.ok(action.cut&&!action.climb)
    storeAxe(s.life,false)
  }
  moveZone(world.player,'yard',axeStand,0)
  const rack=treeAt(s,axeRack[0],axeRack[1]-35,1),take=treeAction(s,p,rack)
  assert.equal(take.carry,true)
  s.life.placed={axe:{x:40,y:60,zone:'yard'}}
  assert.deepEqual(treeChoices(s,p,rack),[])
  assert.ok(!treeAt(s,axeRack[0],axeRack[1]-35,1)?.rack)
  assert.ok(treeAction(s,p,rack).error)
  assert.equal(finishTreeAction(s,p,rack,take,s.day),undefined)
  assert.equal(s.life.timber.axe,false)
})

test('手持调料或扫具时不展示或执行爬树、伐木',()=>{
  const {s,p}=scene()
  storeAxe(s.life,true)
  s.life.pantry={held:'salt'}
  assert.deepEqual(treeChoices(s,p,hit),[])
  assert.equal(treeAction(s,p,{...hit,climb:true}).error,'busy')
  s.life.pantry.held=null
  p.houseCarry='broom'
  assert.deepEqual(treeChoices(s,p,hit),[])
  assert.equal(treeAction(s,p,{...hit,cut:true}).error,'busy')
})

test('只有点伐木才挥斧，完工静默保存一次，半途收斧不结算',()=>{
  let saved=0
  const {world,p,s,work}=scene(()=>saved++)
  storeAxe(s.life,true)
  const cut=treeChoices(s,p,hit,work).find(row=>row.id==='fell')
  const wood=s.stock.wood
  cut.run()
  for(let i=0;i<120;i++)world.player.tick(dt)
  assert.equal(p.active?.chore,'split')
  world.player.stop()
  assert.equal(saved,0)
  assert.equal(s.stock.wood,wood)
  cut.run()
  for(let i=0;i<480;i++)world.player.tick(dt)
  assert.equal(saved,1)
  assert.ok(s.stock.wood>wood)
  assert.equal(s.life.timber.cuts[tree.id],s.day)
})

test('八个方位转动后仍能点到树身、树冠与斧架',()=>{
  const {s}=scene()
  for(let n=0;n<8;n++){
    const angle=n*Math.PI/4
    const hit=(x,y,h)=>{
      const [dx,dy]=turnPlane(0,-h,-angle)
      return treeAt(s,x+dx,y+dy,3,angle)
    }
    assert.equal(hit(...axeRack,40)?.rack,true)
    assert.equal(hit(tree.x,tree.y,74)?.tree.id,tree.id)
    assert.equal(hit(tree.x,tree.y,tree.height*.61)?.tree.id,tree.id)
  }
})

test('同一把腰斧穿过门槛跟人，抬升跟人，搁下后不再显示腰挂',()=>{
  const {world,s,p}=scene(),stage=new T.Group()
  const show=fieldAxe({piece(){},beam(){},rod(){},surfaces:{iron:new T.MeshStandardMaterial()}},stage)
  const axe=stage.getObjectByName('Felling axe')
  storeAxe(s.life,true)
  show(s.life,p)
  assert.ok(axe.visible)
  const y=axe.position.y
  p.active={treeClimb:{lift:82}}
  show(s.life,p)
  assert.equal(axe.position.y-y,82)
  p.active=null
  moveZone(world.player,'hall',[810,663],0)
  show(s.life,p)
  assert.ok(axe.visible&&axe.position.x<0&&axe.position.y>y)
  storeAxe(s.life,false)
  s.life.placed={axe:{x:827,y:663,zone:'hall'}}
  show(s.life,p)
  assert.equal(axe.visible,false)
})

test('点树走近后只扶树，松手停留、环树左右和下地由方向键控制',()=>{
  const {world,s,p,work,stats}=scene()
  const from=[p.x,p.y+83*depth]
  assert.ok(yard.clear(from,[p.x,p.y]))
  moveZone(world.player,'yard',from,-Math.PI/2)
  const life={menu:{showing:()=>false},free:()=>true,gardening:()=>false,work:{current:()=>null}}
  const keys=walkingKeys(()=>({world,life,angle:Math.PI,visit:{focus:{view:'room'}},props:{},run:s,panels:{}}),()=>false)
  const tick=n=>{for(let i=0;i<n;i++){keys.step();world.player.tick(dt);work.step(dt)}}
  storeAxe(s.life,true)
  const energy=stats.energy,wood=s.stock.wood
  work(hit)
  assert.ok(p.walking&&!p.active)
  tick(420)
  const climb=p.active?.treeClimb
  assert.equal(climb?.contact,1)
  assert.ok(Math.abs(treeDistance(p,tree)-climbRadius(tree))<1e-6)
  assert.equal(climb.lift,0)
  assert.equal(stats.energy,energy)
  assert.equal(s.stock.wood,wood)
  keys.down({code:'ArrowUp'});tick(72);keys.up({code:'ArrowUp'})
  const lifted=climb.lift
  assert.ok(lifted>40)
  tick(35)
  assert.equal(climb.lift,lifted)
  assert.equal(keys.jump(),false)
  const start=climb.angle
  keys.down({code:'KeyD'});tick(15);keys.up({code:'KeyD'})
  assert.ok(climb.angle<start)
  keys.down({code:'ArrowLeft'});tick(20);keys.clear()
  assert.ok(climb.angle>start)
  assert.ok(Math.abs(treeDistance(p,tree)-climb.radius)<1e-6)
  assert.ok(yard.walkable([p.x,p.y]))
  keys.down({code:'KeyS'});tick(180);keys.up({code:'KeyS'})
  assert.equal(p.active,null)
  assert.equal(p.walking,false)
  assert.ok(stats.energy<energy)
  assert.equal(stats.health,100)
})

test('庄园成熟树和果树都有可站立且能碰到树皮的落点',()=>{
  const from={zone:'yard',x:431,y:385}
  for(const t of [...estateTrees,...fruitTrees]){
    if(t.stump)continue
    const [x,y]=treeApproach(from,{tree:t,climb:true},yard)
    assert.ok(yard.walkable([x,y]),t.id)
    assert.ok(Math.abs(treeDistance({x,y},t)-climbRadius(t))<1e-6,t.id)
  }
})

function ascent(power,rain){
  const state=scene(),{s,p,stats}=state
  Object.assign(stats,{strength:power,endurance:power})
  s.weather={id:rain?'flood':'clear'}
  s.minute=600
  const {treeClimb:c}=treeAction(s,p,{...hit,climb:true})
  p.active={started:true,treeClimb:c}
  c.up=1
  advanceClimb(s,p,2,yard)
  return {...state,c}
}

test('能力、雨水与树种影响攀爬，失足按高度受伤且只结算一次',()=>{
  const strong=ascent(93,false),weak=ascent(12,false)
  const {s,p,stats,c}=ascent(12,true)
  assert.ok(strong.c.lift>weak.c.lift&&weak.c.lift>c.lift)
  assert.ok(weak.c.load>strong.c.load)
  for(let i=0;i<500&&!c.fellFrom;i++)advanceClimb(s,p,.1,yard)
  assert.ok(c.fellFrom>85)
  assert.equal(stats.health,100)
  advanceClimb(s,p,3,yard)
  assert.ok(c.done&&c.lift===0)
  const health=stats.health
  assert.ok(health<100)
  advanceClimb(s,p,5,yard)
  assert.equal(stats.health,health)
})

test('握住树干后动态双掌留在表皮，双脚交替发力，角色随攀爬抬升',()=>{
  const {p,c}=ascent(80,false)
  p.heading=p.target=c.angle+Math.PI
  p.task='tend'
  p.active.duration=1
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  const feet=[]
  for(const stride of [16,64,112]){
    c.stride=stride
    rig.update(p,dt)
    assert.equal(harvestLift(p),c.lift)
    for(const {hand} of rig.limbs){
      const palm=rig.root.worldToLocal(socket(hand)).multiplyScalar(actorScale(p))
      const r=Math.hypot(palm.x,c.radius-palm.z-3)
      assert.ok(Math.abs(r-tree.radius)<2,'palm '+r+' radius '+tree.radius)
    }
    feet.push(rig.limbs[0].shin.rotation.x)
  }
  assert.ok(Math.abs(feet[0]-feet[1])>.1)
  assert.ok(Math.abs(feet[2]-feet[0])<.01)
})

test('弯曲截面改变手掌接触方向，八个机位攀升和落地时脚点都在画面内',()=>{
  const {p,c}=ascent(80,false)
  const height=c.tree.height
  registerStem(c.tree.kind,[new T.Vector3(),new T.Vector3(19,height,13)],[21,9],height)
  p.heading=p.target=c.angle+Math.PI
  const shoulder=stemAt(c,p,p.height*.8),ankle=stemAt(c,p,22)
  assert.ok(shoulder.r<ankle.r)
  assert.ok(Math.hypot(shoulder.side-ankle.side,shoulder.forward-ankle.forward)>4)
  p.task='tend'
  p.active.duration=1
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  for(let i=0;i<25;i++){
    c.lift=c.stride=c.limit*i/24
    rig.update(p,dt)
    for(const {hand} of rig.limbs){
      const tip=rig.root.worldToLocal(socket(hand)).multiplyScalar(actorScale(p))
      const bark=stemAt(c,p,tip.y)
      const error=Math.abs(Math.hypot(tip.x-bark.side,bark.forward-tip.z-3)-bark.r)
      assert.ok(error<2,'frame '+i+' palm offset '+error)
    }
  }
  const lens=manorCamera()
  lens.connect(p)
  for(let n=0;n<8;n++){
    lens.turnPlan(1,true)
    for(const lift of [0,90,180,c.limit,80,0]){
      c.lift=lift
      for(let i=0;i<30;i++)lens.step(dt)
      const [,foot]=planPoint(lens.frame().yard,p.x,p.y,lift*Math.sqrt(1-depth*depth))
      assert.ok(foot>H*.38&&foot<H*.86)
    }
  }
})
