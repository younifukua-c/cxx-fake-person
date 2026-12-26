import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import test from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate,decision} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {door,enterZone,gate,moveZone,yard} from '../src/core/grounds.js'
import {atBarn} from '../src/core/estate-layout.js'
import {gateOffset,ironEntry} from '../src/core/property-line.js'
import {barnLocal} from '../src/core/barn-space.js'
import {doorStand,doorAmount,doorHandle,doorHeight,openDoor,closeDoor,canOperateDoor,updateDoors,closesBehind} from '../src/core/doorways.js'
import {depth} from '../src/core/country-space.js'
import {onEstate} from '../src/core/property-space.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {choreSpot,finishChore,latchBlock,obstacle,today} from '../src/core/yard-work.js'

function setup(caution=50){
  const world=newHousehold(4),s=estate(world)
  initLife(s,world)
  const h=world.player,p=h.person
  p.nature.caution=caution
  s.weather={id:'clear'}
  const observed=[]
  function walk(point,then){
    let done=false
    h.go(point,()=>{done=true;then?.()})
    for(let i=0;i<2000&&!done;i++)tick()
    assert.ok(done,'completed '+point)
  }
  function tick(){
    updateDoors(s,world)
    h.tick(1/60)
    if(p.doorAction){
      const {id,closing,target,height}=p.doorAction
      assert.ok(target.every(Number.isFinite)&&height>0)
      assert.equal(p.speed,0)
      observed.push([id,closing,p.zone,p.x,p.y,doorAmount(s.life,id)])
    }
  }
  function finish(){
    for(let i=0;i<140&&p.doorAction;i++)tick()
    assert.equal(p.doorAction,undefined)
  }
  return {s,p,h,world,tick,walk,finish,observed}
}

test('前门主动伸手后才穿越，普通人可手动回来关门，读档不重播动作',()=>{
  const {s,p,h,world,walk,observed,finish}=setup()
  assert.equal(doorAmount(s.life,'front'),0)
  assert.equal(openDoor(s,p,'front'),false)
  walk(door.hall,()=>{
    assert.equal(doorAmount(s.life,'front'),1)
    assert.ok(enterZone(world,h,'yard'))
  })
  assert.equal(closeDoor(s,p,'front'),false)
  assert.ok(observed.some(([id,c,zone,,,amount])=>id==='front'&&!c&&zone==='hall'&&amount>0&&amount<1))
  const stop=doorStand(p,'front')
  walk(stop.at)
  assert.equal(doorAmount(s.life,'front'),1)
  assert.ok(closeDoor(s,p,'front'))
  assert.equal(closeDoor(s,p,'front'),false)
  finish()
  assert.equal(doorAmount(s.life,'front'),0)
  assert.ok(openDoor(s,p,'front'))
  finish()
  assert.equal(doorAmount(JSON.parse(JSON.stringify(s.life)),'front'),1)
})

test('谨慎随手关，普通人收到警告后关，大意者不关，停在门口不会夹人',()=>{
  for(const [caution,warned,open] of [[80,false,0],[55,false,1],[55,true,0],[18,true,1]]){
    const {s,p,h,world,walk,observed}=setup(caution)
    s.life.warned=warned
    walk(door.hall)
    assert.ok(enterZone(world,h,'yard'))
    assert.equal(doorAmount(s.life,'front'),1)
    walk([515,456])
    assert.equal(doorAmount(s.life,'front'),open)
    assert.equal(observed.some(([,closing])=>closing),!open)
    assert.equal(p.zone,'yard')
  }
})

test('登记和等候不触发铁门，向外穿行先停步，两侧都能手动关',()=>{
  const {s,p,h,walk,world,finish,observed}=setup()
  moveZone(h,'yard',door.yard,0)
  walk(gate)
  assert.equal(doorAmount(s.life,'gate'),0)
  assert.equal(canOperateDoor(s,world.people.gu.person,'gate'),false)
  for(const at of [[1650,763],gate]){
    walk(at)
    assert.ok(observed.some(([id,c,,x,y,amount])=>id==='gate'&&!c&&Math.abs(gateOffset(x,y)[1])>45&&amount>.1))
    assert.equal(doorAmount(s.life,'gate'),1)
    const stop=doorStand(p,'gate')
    assert.ok(yard.walkable(stop.at))
    walk(stop.at)
    assert.ok(closeDoor(s,p,'gate'))
    finish()
    assert.equal(doorAmount(s.life,'gate'),0)
    observed.length=0
  }
})

test('关门时有人走进门扇扫过区，关门让行；旧档门中有人时保持通行',()=>{
  const {s,p,h,world,tick,finish}=setup()
  moveZone(h,'yard',doorStand({zone:'yard',x:1200,y:490},'gate').at,0)
  assert.ok(openDoor(s,p,'gate'))
  finish()
  assert.ok(closeDoor(s,p,'gate'))
  for(let i=0;i<25;i++)tick()
  assert.ok(doorAmount(s.life,'gate')<1)
  moveZone(world.people.dad,'yard',[ironEntry.x,ironEntry.y],0)
  finish()
  assert.equal(doorAmount(s.life,'gate'),1)
  assert.equal(closeDoor(s,p,'gate'),false)
  const old={life:{}}
  updateDoors(old,world)
  assert.equal(doorAmount(old.life,'gate'),1)
})

test('已查门闩记录留存，铁门开启后必须手动合严才能再次插闩',()=>{
  const {s,p,h,world,walk,tick,finish}=setup()
  const latch=()=>finishChore(s,world,p,'latch',s.day)
  const stats=s.people[p.id],energy=stats.energy
  moveZone(h,'yard',gate,0)
  assert.equal(obstacle(s,p,'latch'),'away')
  const station=choreSpot('latch',p)
  assert.ok(yard.walkable(station.at))
  walk(station.at)
  const [x,y]=doorHandle(p,'gate')
  assert.ok(Math.hypot(x-p.x,(y-p.y)/depth)<68)
  assert.ok(Math.abs(Math.atan2((y-p.y)/depth,x-p.x)-station.face)<1e-6)
  assert.equal(obstacle(s,p,'latch'),'waiting')
  assert.ok(decision(s,'refuse'))
  assert.equal(latchBlock(s,{zone:'yard',x:1650,y:763}),'latchInside')
  assert.ok(latch())
  assert.equal(s.life.gateLatched,true)
  assert.equal(latch(),false)
  const initial=today(s).latch
  assert.equal(stats.energy,energy-1)
  walk(doorStand(p,'gate').at)
  assert.ok(openDoor(s,p,'gate'))
  tick()
  assert.equal(doorAmount(s.life,'gate'),0)
  assert.equal(s.life.gateLatched,true)
  assert.equal(latchBlock(s),'closeGateFirst')
  finish()
  assert.equal(s.life.gateLatched,false)
  assert.ok(world.events.facts.has('latched'))
  assert.equal(today(s).latch,initial)
  assert.equal(latchBlock(s),'closeGateFirst')
  assert.ok(closeDoor(s,p,'gate'))
  for(let i=0;i<56;i++)tick()
  assert.equal(doorAmount(s.life,'gate'),0)
  assert.equal(latchBlock(s),'closeGateFirst')
  finish()
  assert.equal(latchBlock(s),'')
  walk(choreSpot('latch',p).at)
  assert.ok(latch())
  assert.equal(s.life.gateLatched,true)
  assert.equal(stats.energy,energy-2)
  const snap=JSON.parse(JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{})))
  delete snap.estate.life.gateLatched
  assert.ok(restoreWorld(snap).events.facts.has('latched'))
  assert.equal(latchBlock(snap.estate),'done')
})

test('检查期间另一人开门不结算，不扣精力，旧档开启时解除物理闩',()=>{
  const {s,p,h,world}=setup()
  assert.ok(decision(s,'refuse'))
  moveZone(h,'yard',choreSpot('latch',p).at,0)
  assert.equal(obstacle(s,p,'latch'),'')
  const stats=s.people[p.id],before=stats.energy
  // Another traveller already started the opening gesture as we arrived.
  const other=world.people.dad
  moveZone(other,'yard',doorStand({zone:'yard',x:1650,y:763},'gate').at,0)
  other.go(gate)
  for(let i=0;i<100&&!doorAmount(s.life,'gate');i++)other.tick(1/60)
  assert.ok(doorAmount(s.life,'gate')>0)
  assert.equal(obstacle(s,p,'latch'),'closeGateFirst')
  assert.equal(finishChore(s,world,p,'latch',s.day),false)
  assert.equal(stats.energy,before)
  assert.equal(today(s).latch,undefined)
  assert.equal(world.events.facts.has('latched'),false)
  const old={life:{doors:{gate:1},gateLatched:true}}
  updateDoors(old,world)
  assert.equal(old.life.gateLatched,false)
})

test('到谷仓外场不动门，进仓前推开，谨慎者离开门轨后关门',()=>{
  const {s,p,h,walk,observed}=setup(86)
  moveZone(h,'yard',atBarn(0,301),0)
  walk(atBarn(0,114))
  assert.equal(doorAmount(s.life,'barn'),0)
  walk(atBarn(0,-205))
  assert.ok(barnLocal(p.x,p.y)[1]<-200)
  assert.ok(observed.some(([id,c,,x,y])=>id==='barn'&&!c&&barnLocal(x,y)[1]>70))
  assert.ok(observed.some(([id,c,,x,y])=>id==='barn'&&c&&barnLocal(x,y)[1]<-60))
  assert.equal(doorAmount(s.life,'barn'),0)
})

test('危险依据已听见的动静、提醒与当前暴雨，预报和隐藏身份不影响门',()=>{
  const {s,p}=setup()
  s.weather={id:'flood'}
  s.minute=130
  s.cases=[{day:1,heard:[],source:'unknown'}]
  assert.equal(closesBehind(s,p),false)
  s.minute=660
  assert.ok(closesBehind(s,p))
  s.weather={id:'clear'}
  s.cases[0].heard.push({type:'glass'})
  assert.ok(closesBehind(s,p))
  s.day=3
  assert.equal(closesBehind(s,p),false)
})

test('碰到门闩前改道取消，开门中存档不重播旧动作和到达回调',()=>{
  const {s,p,h,world,tick}=setup()
  const stand=doorStand(p,'front')
  moveZone(h,'hall',stand.at,0)
  h.go(door.hall)
  for(let i=0;i<20&&!p.doorAction;i++)tick()
  assert.ok(p.doorAction)
  h.stop()
  tick()
  assert.equal(doorAmount(s.life,'front'),0)
  assert.equal(p.doorAction,undefined)
  let reached=0
  h.go(door.hall,()=>reached++)
  for(let i=0;i<60&&doorAmount(s.life,'front')<.2;i++)tick()
  assert.ok(doorAmount(s.life,'front')>.1&&doorAmount(s.life,'front')<1)
  const snap=JSON.parse(JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{})))
  const next=restoreWorld(snap)
  next.tick(.4)
  assert.equal(next.player.person.doorAction,undefined)
  assert.equal(doorAmount(snap.estate.life,'front'),1)
  assert.equal(reached,0)
})

test('跑到门边先减速，伸手时双脚停住，保留原路线',()=>{
  for(const [id,zone,start,end] of [
    ['front','hall',[1020,674],door.hall],
    ['gate','yard',[1200,520],[1650,763]],
    ['barn','yard',atBarn(0,395),atBarn(0,-320)]
  ]){
    const {p,h}=setup()
    moveZone(h,zone,start,0)
    h.go(end)
    p.running=true
    let peak=0,standing=null
    for(let i=0;i<1000&&p.walking;i++){
      const speed=p.speed
      peak=Math.max(peak,speed)
      h.tick(1/90)
      if(!p.doorAction)continue
      assert.equal(p.doorAction.id,id)
      if(!standing){
        assert.ok(speed<65,id+' braking speed '+speed)
        standing=[p.x,p.y]
      }
      assert.deepEqual([p.x,p.y],standing)
    }
    assert.ok(peak>200&&standing,id)
    assert.deepEqual([p.x,p.y],end)
  }
})

test('前门剖切不切掉门把手，门里门外取到同一把手轴心',async t=>{
  const hook=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
  t.after(()=>hook.deregister())
  const T=await import('three')
  const {porchDoor}=await import('../src/render/porch-door.js')
  const scene=new T.Scene(),centres=[]
  const front=porchDoor({scene,beam(){},rod(){},oval(parent,kind,tint,x,y,z){
    if(y===doorHeight('front'))centres.push(new T.Vector3(x,y,z))
  }})
  const leaf=scene.getObjectByName('Front door')
  assert.equal(centres.length,2)
  const spindle=centres[0].lerp(centres[1],.5)
  for(const amount of [0,.48,1]){
    front({doors:{front:amount}},false)
    assert.ok(leaf.visible)
    const point=leaf.localToWorld(spindle.clone())
    for(const zone of ['hall','yard']){
      const [x,y]=door[zone]
      const handle=doorHandle({zone,x,y},'front',amount)
      const [u,v]=onEstate(zone,...handle)
      assert.ok(Math.hypot(point.x-u,point.z*depth-v)<1e-6)
    }
  }
})
