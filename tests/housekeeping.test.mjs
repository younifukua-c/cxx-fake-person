import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,decision} from '../src/core/estate.js'
import {initLife,advanceLife,newMorning} from '../src/core/daily-life.js'
import {syncPeople,restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {level} from '../src/core/room.js'
import {cleaningRack} from '../src/core/housekeeping.js'
import {itemHome,carriedItem,misplacedItems} from '../src/core/house-items.js'
import {hooks} from '../src/core/coat-hooks.js'
import {actorScale} from '../src/core/gait.js'
import {grip} from '../src/render/actor-contacts.js'

function home(){
  const w=newHousehold(2),s=estate(w)
  initLife(s,w)
  return {s,w,p:w.people.mom.person}
}
function tick({s,w},dt=.15){
  advance(s,1.5*dt)
  advanceLife(s,w,dt)
  w.tick(dt)
}
function wait(sim,predicate,steps=310){
  for(let i=0;i<steps;i++){
    tick(sim)
    if(predicate())return
  }
  assert.fail(JSON.stringify([sim.s.minute,sim.p.x,sim.p.y,sim.p.dailyTarget,sim.s.life.housekeeping]))
}
function reload({s,w}){
  const file=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const copy=restoreWorld(file)
  return {s:file.estate,w:copy,p:copy.people.mom.person}
}
function patrol(at=[885,642],item=[925,642]){
  const sim=home()
  sim.s.minute=577
  moveZone(sim.w.people.mom,'hall',at,0)
  sim.s.life.houseItems={fieldGuide:{zone:'hall',x:item[0],y:item[1]}}
  return sim
}

test('three visits fit around cooking, meals and retirement without stranding tools',()=>{
  const sim=home(),{s,w,p}=sim
  decision(s,'admit')
  w.people.gu.person.memory.state.admitted=true
  s.day=2;s.minute=325
  syncPeople(s,w)
  newMorning(s,w)
  const clean=[],hung=[],stops=[new Map(),new Map(),new Map()]
  let previous
  while(s.minute<1439){
    tick(sim)
    const state=s.life.housekeeping,tool=p.housework?.tool
    if(state.active?.action==='look'&&state.active.time>0){
      assert.ok(!p.walking)
      stops[state.active.slot].set(state.active.stop??0,[Math.round(p.x),Math.round(p.y)])
    }
    if(tool){
      assert.equal(state.tools[tool].holder,p.id)
      assert.ok(!p.cupId&&!p.bed&&!p.serving&&!p.houseCarry)
      assert.equal(p.zone,'hall')
      if(p.housework.cleaning)clean[state.active.slot]=tool
    }else if(previous){
      const [x,y]=cleaningRack[previous].stand
      assert.ok(Math.hypot(p.x-x,p.y-y)<5)
      hung.push(previous)
    }
    previous=tool
  }
  for(const route of stops){
    assert.deepEqual([...route.keys()],[0,1,2])
    const [a,b,c]=route.values()
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])+Math.hypot(b[0]-c[0],b[1]-c[1])>180)
  }
  assert.deepEqual(clean,['broom','mop','broom'])
  assert.deepEqual(hung,clean)
  assert.deepEqual(s.life.housekeeping.finished,[0,1,2])
  assert.deepEqual(s.life.housekeeping.tools,{})
  assert.ok(s.life.plan.meals.every(m=>m.done&&m.cleaned))
  assert.ok(p.bed)
})

test('a floor object behind the cook or behind furniture cannot start a pickup',()=>{
  const behind=patrol(undefined,[845,642])
  tick(behind)
  assert.equal(behind.s.life.housekeeping.active.action,'look')
  const blocked=patrol([712,425],[772,425])
  assert.ok(level.walkable([772,425])&&!level.clear([712,425],[772,425]))
  tick(blocked)
  assert.equal(blocked.s.life.housekeeping.active.action,'look')
  const seen=patrol()
  tick(seen)
  assert.equal(seen.s.life.housekeeping.active.action,'collect')
  assert.equal(carriedItem(seen.s.life,seen.p),undefined)
  seen.s.life.houseItems.fieldGuide.x=845
  tick(seen)
  assert.equal(seen.s.life.housekeeping.active.action,'look')
  assert.equal(misplacedItems(seen.s.life)[0].x,845)
})

test('a found book really travels with its holder and returns to its own shelf across a save',()=>{
  const sim=patrol()
  wait(sim,()=>sim.p.houseCarry==='fieldGuide')
  assert.ok(Math.hypot(sim.p.x-925,sim.p.y-642)<39)
  const copy=reload(sim)
  assert.equal(carriedItem(copy.s.life,copy.p),'fieldGuide')
  wait(copy,()=>!copy.p.houseCarry)
  const [x,y]=itemHome('fieldGuide')
  assert.ok(Math.hypot(copy.p.x-x,copy.p.y-y)<30)
  assert.deepEqual(copy.s.life.houseItems,{})
})

test('a dropped umbrella travels to the coat hook while held gear stays with its owner',()=>{
  const sim=patrol(),{s,p}=sim
  delete s.life.houseItems.fieldGuide
  const umbrella={x:925,y:642,zone:'hall'}
  const coat={x:933,y:642,zone:'hall',held:true}
  s.life.gear={umbrella,raincoat:coat}
  wait(sim,()=>p.houseCarry==='umbrella')
  assert.equal(umbrella.carrier,p.id)
  wait(sim,()=>umbrella.hanging)
  assert.deepEqual([umbrella.x,umbrella.y],hooks.umbrella)
  assert.equal(umbrella.carrier,undefined)
  assert.equal(coat.held,true)
  assert.equal(coat.hanging,undefined)
})

test('an interrupted shift puts its tool down at the worker and never delays cooking',()=>{
  const sim=home()
  wait(sim,()=>sim.p.housework?.tool==='broom')
  const copy=reload(sim)
  tick(copy)
  assert.equal(copy.p.housework.tool,'broom')
  const {s,p}=copy
  const position=[p.x,p.y]
  s.day=2
  s.life.plan.washed.push(p.id)
  s.life.plan.meals[0].done=true
  s.minute=s.life.plan.meals[1].start
  tick(copy)
  assert.equal(p.housework,undefined)
  assert.deepEqual(s.life.housekeeping.tools.broom.at,position)
  assert.equal(p.dailyTarget,'cut-午饭')
})

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {cleaningTools}=await import('../src/render/housekeeping-tools.js')

test('broom and mop have independent stands, a level cleaning head and two fixed grips',()=>{
  const {w,p,s}=home()
  const scene=new T.Scene(),render=cleaningTools(scene)
  const rig=actorRig(new T.Group(),p.profile.appearance.model)
  const scale=actorScale(p)
  moveZone(w.people.mom,'hall',[776,466],.21)
  render(s.life)
  for(const tool of ['broom','mop']){
    const station=scene.getObjectByName('Household '+tool)
    assert.ok(station.visible)
    s.life.housekeeping={tools:{[tool]:{holder:p.id}}}
    render(s.life)
    assert.equal(station.visible,false)
    p.housework={tool,cleaning:true}
    const points=[]
    for(let i=0;i<150;i++){
      p.elapsed=i/60
      rig.update(p,1/60)
      rig.root.parent.updateWorldMatrix(true,true)
      const {head,shaft}=rig.cleaners[tool]
      if(i>42){
        const y=new T.Box3().setFromObject(head).min.y*scale
        assert.ok(y>=0&&y<.1)
      }
      for(const [k,{hand,sign}] of rig.limbs.entries()){
        const skin=hand.localToWorld(new T.Vector3(-sign*grip[0],grip[1],grip[2]))
        const point=shaft.worldToLocal(skin)
        assert.ok(Math.hypot(point.x,point.z)<.1)
        points[k]??=point.y
        assert.ok(Math.abs(point.y-points[k])<.1)
      }
    }
    assert.ok(points[0]-points[1]>20)
    delete p.housework
    rig.update(p,1/60)
    assert.equal(rig.cleaners[tool].group.visible,false)
    s.life.housekeeping.tools={}
    render(s.life)
    assert.ok(station.visible)
  }
})
