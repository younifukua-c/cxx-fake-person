import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {actorScale} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
import {coatStand} from '../src/core/home-gear.js'
import {gearHeight} from '../src/core/coat-hooks.js'
import {casks} from '../src/core/farm-fixtures.js'
import {bedroomMenu} from '../src/ui/bedroom.js'
import {homeActions,homeTarget} from '../src/ui/home-actions.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,c,next)=>next(aliases[id]??id,c)})
const {estateCraft,project,locate,vertical}=await import('../src/render/estate-craft.js')
const {house}=await import('../src/render/estate-house.js')
const {roomSections}=await import('../src/render/estate-section.js')
const {estateLamps}=await import('../src/render/estate-weather.js')
const {batchFittings}=await import('../src/render/estate-batches.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {handleSocket}=await import('../src/render/house-reach.js')
hook.deregister()

const stage=({x,y,scale},[u,v])=>[x+u*scale,y+v*scale]
const hall={x:-1061,y:-344,scale:1.56}
function room(t){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},{get:(o,k)=>k in o?o[k]:()=>ctx})
  globalThis.document={createElement:()=>({getContext:()=>ctx}),getElementById:()=>({})}
  t.after(()=>{delete globalThis.document})
  t.mock.method(globalThis,'setTimeout',()=>{})
  const scene=new T.Scene(),a=estateCraft(scene)
  const update=house(a)
  a.flush()
  const clip=roomSections(a),lamps=estateLamps(a)
  batchFittings(scene)
  const props={life:{switches:{}}}
  coatStand(props.life)
  lamps.prepare(props,[],.86)
  const hit=(xy,f=hall)=>homeTarget(props.life,props.fixtures,{hall:f},...stage(f,xy))
  const wash=props.fixtures.find(f=>f.zone==='hall'&&f.washroom)
  return {scene,lamps,clip,props,hit,wash,update}
}

test('门厅开关锚在拨杆，镜灯锚在灯管，切墙和镜头变化不泄漏隐藏目标',t=>{
  const {scene,lamps,clip,props,hit,wash}=room(t)
  const plate=scene.getObjectByName('Switch '+wash.id)
  assert.equal(plate.parent.name,'Wall by the stairs')
  const toggle=project(plate.localToWorld(new T.Vector3(0,0,5)))
  const glass=scene.getObjectByName('Vanity mirror').localToWorld(new T.Vector3(0,48,20))
  const lamp=project(glass)
  for(const f of [hall,{x:-5860,y:-1700,scale:5}]){
    for(const [part,xy] of [['switch',toggle],['lamp',lamp]]){
      const item=hit([xy[0]+2,xy[1]-1],f)
      assert.equal(item.part,part)
      assert.equal(item.id,wash.id)
      assert.equal(item.on,false)
      assert.deepEqual(item.anchor,stage(f,xy))
    }
  }
  for(const light of props.fixtures){
    if(!light.hidden)assert.equal(hit(light.edgeAt??light.lampAt??[light.u,light.v]).id,light.id)
    if(light.edgeAt)assert.notEqual(hit(light.lampAt)?.id,light.id)
    if(light.switchAt)assert.equal(hit(light.switchAt).id,light.id)
    if(light.pull){
      const plate=scene.getObjectByName('Switch '+light.id)
      const rear=project(plate.localToWorld(new T.Vector3(0,0,5)))
      assert.notEqual(hit(rear)?.id,light.id)
      assert.equal(hit(light.pull.at).id,light.id)
    }
  }
  assert.deepEqual(props.life.switches,{})
  const p={zone:'hall',x:1382,y:385}
  clip(p,[p])
  lamps.prepare(props,[p],.86)
  assert.equal(plate.parent.visible,false)
  assert.notEqual(hit(toggle)?.id,wash.id)
  assert.equal(hit(lamp).id,wash.id)
  p.x=1200;p.y=297
  clip(p,[p])
  lamps.prepare(props,[p],.86)
  assert.notEqual(hit(lamp)?.id,wash.id)
  assert.notEqual(hit(toggle)?.id,wash.id)
  p.x=1300;p.y=691
  clip(p,[p])
  lamps.prepare(props,[p],.86)
  assert.equal(hit(toggle).id,wash.id)
  assert.equal(hit(lamp).id,wash.id)
})

test('门廊灯开关固定于门框，收起立柱后仍有承托，门扇转动不带走开关',t=>{
  const {scene,props,lamps,hit,update}=room(t)
  const light=props.fixtures.find(f=>f.porch)
  const plate=scene.getObjectByName('Switch '+light.id)
  assert.equal(plate.parent.name,'Porch threshold')
  const grip=plate.getObjectByName('Switch grip')
  const start=grip.getWorldPosition(new T.Vector3())
  const hero={id:'zhou',x:488,y:443,zone:'yard'}
  for(const front of [0,.5,1]){
    props.life.doors={front}
    update(front,false,true,false,0,[hero],props.life)
    lamps.prepare(props,[hero],.86)
    assert.equal(scene.getObjectByName('Porch uprights').visible,false)
    assert.ok(grip.getWorldPosition(new T.Vector3()).distanceTo(start)<.01)
    const item=hit(project(start))
    assert.equal(item.id,light.id)
    assert.equal(item.part,'switch')
  }
})

test('走到门厅后手掌随拨杆，打断能复位，床头灯走到拉绳，任一动作只改变所选灯',t=>{
  const {scene,lamps,props,wash,hit,update}=room(t)
  const w=newHousehold(53,true),p=w.player.person
  for(const other of w.all)if(other!==p)other.absent=true
  moveZone(w.player,'hall',[1300,691],-1.4)
  const node=new T.Group(),rig=actorRig(node,p.profile.appearance.model)
  const idle=()=>{},save=t.mock.fn()
  const menu=bedroomMenu(props,w,{save},w.player.go)
  const life={menu:{close:idle},cross:(zone,fn)=>fn(),useBedsideLight:(id,on)=>menu.choose(id,on?'on':'off')}
  const home=homeActions(props,w.player,life,{cancel:idle},{showActions:idle},save)
  const plate=scene.getObjectByName('Switch '+wash.id)
  const handle=plate.getObjectByName('Switch grip'),lever=handle.parent
  const initial=lever.rotation.x
  let elapsed=0
  function step(){
    w.player.tick(1/60)
    elapsed+=1/60
    update(elapsed,false,false,false,0,[p],props.life)
    lamps.prepare(props,[p],.86)
  }
  for(const interrupt of [true,false,false]){
    const before={...props.life.switches},selected=hit(wash.switchAt)
    home.approach(selected)
    assert.ok(p.walking)
    let contacts=0
    for(let i=0;i<600&&(p.walking||p.active);i++){
      assert.deepEqual(props.life.switches,before)
      step()
      if(!p.active)continue
      assert.deepEqual([p.x,p.y],wash.stand)
      assert.equal(p.active.lightSwitch,wash.id)
      locate(node,p.x,feet(p))
      node.scale.setScalar(1)
      rig.update(p,1/60)
      node.scale.setScalar(actorScale(p))
      rig.root.updateWorldMatrix(true,true)
      const u=p.phase/p.active.duration
      if(u<.27||u>.9)continue
      const grip=handle.getWorldPosition(new T.Vector3())
      assert.ok(handleSocket(rig.limbs[0].hand).distanceTo(grip)<1)
      contacts++
      if(interrupt&&u>.68){
        assert.notEqual(lever.rotation.x,initial)
        w.player.stop()
        step()
        assert.equal(lever.rotation.x,initial)
        break
      }
    }
    assert.ok(contacts>10)
    if(!interrupt)before[wash.id]=!selected.on
    assert.deepEqual(props.life.switches,before)
    assert.equal(hit(wash.switchAt).on,!!before[wash.id])
  }
  assert.equal(save.mock.callCount(),2)
  const flame=scene.getObjectByName('lighter flame').children.find(o=>o.isInstancedMesh&&o.instanceColor)
  const hue=flame.instanceColor.array.slice()
  for(const lamp of props.fixtures.filter(f=>f.pull)){
    const selected=hit(lamp.lampAt)
    home.approach(selected)
    for(let i=0;i<1900&&p.walking;i++)w.player.tick(1/60)
    assert.equal(p.active.fixture,lamp.pull.id)
    assert.ok(p.active.homeReach.moving)
    for(let i=0;i<150&&p.active;i++)step()
    assert.equal(props.life.switches[lamp.id],true)
    assert.deepEqual(flame.instanceColor.array,hue)
  }
  assert.equal(save.mock.callCount(),4)
  home.approach(hit(wash.switchAt))
  assert.ok(p.walking)
  props.life.switches[wash.id]=true
  for(let i=0;i<1900&&p.walking;i++)w.player.tick(1/60)
  assert.ok(!p.walking&&!p.active)
  assert.equal(props.life.switches[wash.id],true)
  assert.equal(save.mock.callCount(),4)
})

test('悬停锚点随镜头平移缩放，走近时更改灯态不会显示相反动作',()=>{
  const state={},item=coatStand(state).flashlight
  const yard={x:536,y:339,scale:hall.scale}
  const hit=([x,y])=>homeTarget(state,[],{hall,yard},x+2,y-2)
  const rack=stage(hall,[item.x,item.y-vertical*gearHeight(item.id,true)])
  assert.deepEqual(hit(rack).anchor,rack)
  const cask=casks[0],tap=stage(yard,[cask.x,cask.y-vertical*cask.height])
  assert.deepEqual(hit(tap).anchor,tap)
  const f={kind:'light',id:'wall',u:90,v:220,on:false,switchAt:[150,160]}
  state.switches={[f.id]:true}
  const on=homeTarget(state,[f],{hall},...stage(hall,f.switchAt))
  assert.equal(on.on,true)
  assert.equal(f.on,false)
})
