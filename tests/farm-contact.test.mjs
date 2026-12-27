import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {actorScale,depth} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
import {casks,siloHatch} from '../src/core/farm-fixtures.js'
import {yardOrigin} from '../src/core/property-space.js'
import {penValve,drinkingTub} from '../src/core/pen-water.js'
import {byre} from '../src/core/estate-layout.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,c,next)=>next(aliases[id]??id,c)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {handleSocket}=await import('../src/render/house-reach.js')
const {locate}=await import('../src/render/estate-craft.js')
const {buildSilo}=await import('../src/render/estate-farm-silo.js')
const {verge}=await import('../src/render/estate-verge.js')
const {troughSupply}=await import('../src/render/pen-water.js')
const {waterJet}=await import('../src/render/water-jet.js')
hook.deregister()

test('cup and tap share an accelerating stream that narrows, clears the rim and stops at the chosen level',()=>{
  const {mesh,update}=waterJet(new T.Group(),'jet')
  const outlet=new T.Vector3(0,90,0)
  update(outlet,70,125,1.65,1,.2,0)
  const {position}=mesh.geometry.attributes
  const point=i=>mesh.localToWorld(new T.Vector3().fromBufferAttribute(position,i))
  const last=position.count-1,top=point(0),bottom=point(last),middle=point(last/2-5)
  assert.ok(Math.abs(top.y-90)<.0001&&Math.abs(bottom.y-20)<.0001)
  assert.ok(middle.y>55&&bottom.z>top.z)
  assert.ok(Math.abs(point(last-5).z-bottom.z)<Math.abs(point(5).z-top.z))
  update(outlet,70,125,1.65,1,.2,.1,.8,.2)
  assert.ok(point(0).y<90&&point(last).y>20)
  update(outlet,0,125,1.65,1,.2,.2)
  assert.equal(mesh.visible,false)
})

test('水柱接到实际水位，关阀后水波衰减，平静后不再逐帧改顶点',()=>{
  const pen=new T.Group(),tub=new T.Group()
  tub.position.y=3
  pen.add(tub)
  const supply=troughSupply({beam(){},rod(){}},pen,tub)
  const stream=pen.getObjectByName('Trough inlet'),surface=tub.getObjectByName('Trough water')
  const pos=surface.geometry.attributes.position
  const water={open:true,tub:12}
  const update=t=>supply(t,{penWater:water})
  update(.1)
  const hit=stream.position.clone().sub(new T.Vector3(drinkingTub.x,0,drinkingTub.z))
    .applyAxisAngle(new T.Vector3(0,1,0),-drinkingTub.turn)
  let index=-1
  for(let i=0;i<pos.count;i++)if(Math.hypot(pos.getX(i)-hit.x,pos.getZ(i)-hit.z)<.01)index=i
  assert.ok(index>=0)
  const ripple=()=>Math.abs(pos.getY(index))
  assert.ok(stream.visible&&ripple()>.4)
  assert.ok(Math.abs(stream.position.y-stream.scale.y/2-surface.position.y-tub.position.y)<1e-5)
  water.open=false
  update(.4)
  assert.ok(!stream.visible&&ripple()>.01&&ripple()<.35)
  update(3)
  assert.ok(ripple()<1e-6)
  const version=pos.version
  update(4)
  assert.equal(pos.version,version)
  water.tub=0
  update(5)
  assert.ok(!surface.visible)
})

test('院子存在高度差和坐标偏移时，转动的筒仓门闩与水龙头仍在掌心',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  t.mock.method(T.FileLoader.prototype,'load',(url,load)=>load([]))
  const scene=new T.Scene(),yard=locate(new T.Group(),...yardOrigin,-21)
  scene.add(yard)
  const noop=()=>{}
  const a={surfaces:{matte:new T.MeshStandardMaterial()},beam:noop,rod:noop,shade:noop,glow:noop,
    flush:noop,piece:()=>({})}
  const hatch=buildSilo(a,yard),rack=verge(a,yard)
  const paddock=locate(new T.Group(),byre.x,byre.y)
  paddock.rotation.y=byre.yaw
  yard.add(paddock)
  const tub=new T.Group()
  paddock.add(tub)
  const valve=troughSupply(a,paddock,tub)
  const w=newHousehold(34,true),p=w.player.person
  const node=new T.Group(),rig=actorRig(node,p.profile.appearance.model)
  yard.add(node)
  for(const item of [siloHatch,...casks,penValve]){
    const [x,y]=item.stand
    moveZone(w.player,'yard',item.stand,Math.atan2((item.y-y)/depth,item.x-x))
    locate(node,p.x,feet(p))
    w.player.perform('handleItem',1.42,noop)
    p.active.farmFixture=item.id
    p.active.homeReach={moving:true}
    const grip=yard.getObjectByName(item===siloHatch?'Silo latch grip':item===penValve?'Trough valve grip':item.id+' tap grip')
    let samples=0,error=0
    for(let i=0;i<210;i++){
      w.tick(1/60)
      if(!p.active)break
      const u=p.active.started?p.phase/p.active.duration:0
      const t=Math.min(1,Math.max(0,(u-.25)*5),Math.max(0,(.93-u)*5))
      const amount=t*t*(3-2*t)
      if(item===siloHatch)hatch(amount,p.active.homeReach)
      else if(item===penValve)valve(i/60,{},p.active,u)
      else rack({},p.active,amount)
      node.scale.setScalar(1)
      rig.update(p,1/60)
      node.scale.setScalar(actorScale(p))
      rig.root.updateWorldMatrix(true,true)
      if(u<.27||u>.90)continue
      samples++
      const hand=handleSocket(rig.limbs[0].hand)
      error=Math.max(error,hand.distanceTo(grip.getWorldPosition(new T.Vector3())))
    }
    assert.ok(samples>20&&error<1,item.id+' '+samples+' '+error)
  }
})
