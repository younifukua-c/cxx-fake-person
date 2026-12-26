import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {coatStand,handleGear} from '../src/core/home-gear.js'
import {actorScale} from '../src/core/gait.js'
import {hooks,gearHeight} from '../src/core/coat-hooks.js'

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':
  id==='/three/utils/BufferGeometryUtils.js'?'three/addons/utils/BufferGeometryUtils.js':id,context)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {estateGear}=await import('../src/render/estate-gear.js')
const {linen}=await import('../src/render/estate-textiles.js')
const {grip}=await import('../src/render/actor-contacts.js')
const {locate}=await import('../src/render/estate-craft.js')

function setup(t){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const world=newHousehold(0,true),p=world.player.person
  world.tick(1/60)
  p.zone='hall'
  const life={soilWater:.8},items=coatStand(life)
  const scene=new T.Scene(),node=new T.Group()
  const rig=actorRig(node,p.profile.appearance.model)
  const cell=new T.Group(),body=new T.Group()
  body.name='body'
  rig.spine.add(cell)
  cell.add(body)
  node.scale.setScalar(actorScale(p))
  scene.add(node)
  const surfaces={wood:new T.MeshStandardMaterial(),linen:linen()}
  const gear=estateGear({scene,surfaces})
  const model=name=>scene.getObjectByName(name)
  let time=0
  function frame(dt=1/60){
    time+=dt
    rig.update(p,dt)
    gear(life,p,time)
    gear.mount(node,p)
    scene.updateMatrixWorld(true)
  }
  function palm(index){
    const {hand,sign}=rig.limbs[index]
    return hand.localToWorld(new T.Vector3(-sign*grip[0],grip[1],grip[2]))
  }
  return {p,life,items,node,rig,frame,gear,palm,model}
}

test('伞肋随滑套展开、反转，伞顶跟随握点，遮雨范围不留在场景里',t=>{
  const {items,p,frame,model,gear,node,palm}=setup(t)
  Object.assign(items.umbrella,{held:true,hanging:false})
  p.zone='yard'
  frame()
  const canopy=model('folding canopy')
  const diameter=()=>new T.Box3().setFromObject(canopy,true).getSize(new T.Vector3()).x
  items.umbrella.on=true
  frame(.44)
  const mid=gear.cover.w
  assert.ok(mid>5&&mid<77)
  frame(.3)
  const open=diameter()
  assert.ok(open>140&&open<171)
  assert.equal(gear.cover.w,79)
  const first=gear.cover.clone()
  node.position.x+=23
  frame(0)
  assert.ok(Math.abs(first.x+23-gear.cover.x)<1e-6)
  assert.ok(model('walking umbrella').position.distanceTo(palm(1))<1e-6)
  assert.ok(Math.abs(gear.canopyAxis.length()-1)<1e-8)
  items.umbrella.on=false
  frame(.18)
  const partial=gear.cover.w
  assert.ok(partial>0&&partial<79)
  items.umbrella.on=true
  frame(.02)
  assert.ok(gear.cover.w>partial&&gear.cover.w<79)
  items.umbrella.on=false
  frame(.81)
  assert.equal(gear.cover.w,0)
  assert.ok(diameter()<open*.4)
  items.umbrella.on=true
  frame(.75)
  node.visible=false
  frame()
  assert.equal(gear.cover.w,0)
})

test('雨衣从架上离开、套上两臂、渐湿，脱下时在身后折起',t=>{
  const {items,p,frame,model,rig}=setup(t)
  frame()
  const coat=model('waxed raincoat'),shell=coat.children[0],body=shell.children[0]
  assert.equal(coat.position.x,hooks.raincoat[0])
  const start=coat.position.clone()
  Object.assign(items.raincoat,{held:true,hanging:false,on:true})
  frame(.26)
  assert.ok(coat.visible&&coat.position.distanceTo(start)>1)
  const mid=coat.position.clone()
  frame(.95)
  const spine=rig.spine.getWorldPosition(new T.Vector3())
  assert.ok(mid.distanceTo(spine)>1)
  assert.ok(body.getWorldPosition(new T.Vector3()).distanceTo(spine)<1e-5)
  const sleeve=shell.children[2]
  assert.ok(sleeve.getWorldPosition(new T.Vector3()).distanceTo(rig.limbs[0].arm.getWorldPosition(new T.Vector3()))<1e-5)
  const cloth=body.children.find(o=>o.material?.normalMap?.name==='/art/estate/flax-nor_gl.webp')
  assert.equal(cloth.material.roughnessMap.name,'/art/estate/flax-rough.webp')
  const min=()=>Math.min(...cloth.geometry.attributes.position.array.filter((_,i)=>i%3===1))
  const dry=min(),gloss=cloth.material.roughness
  p.rainExposure=.7
  frame(.62)
  assert.ok(min()<dry-3&&cloth.material.roughness<gloss)
  const size=shell.scale.y
  items.raincoat.on=false
  frame(.68)
  assert.ok(shell.scale.y<size&&shell.scale.y>size*.27)
  frame(.64)
  assert.ok(shell.scale.y<size*.28)
  assert.ok(!model('edge runoff').visible)
})

test('手电转入右手、随身移动并放回指定地面，读档不重播',t=>{
  const {life,items,p,frame,palm,node,model}=setup(t)
  locate(node,1180,625)
  Object.assign(items.flashlight,{held:true,on:true,hanging:false})
  frame()
  const light=model('field torch'),beam=model('field torch beam')
  assert.ok(light.visible&&beam.intensity>0)
  for(let i=0;i<12;i++){
    node.position.x+=2
    p.heading=i*Math.PI/6
    frame()
    assert.ok(light.position.distanceTo(palm(0))<1e-6)
  }
  const where=[p.x+35,p.y]
  assert.equal(handleGear(life,p,'flashlight',true,where),true)
  frame(.18)
  const ground=gearHeight('flashlight',false)
  assert.ok(light.position.y>ground)
  frame(.44)
  assert.equal(light.position.y,ground)
  assert.equal(light.position.x,where[0])
  assert.equal(beam.intensity,0)
  life.gear=structuredClone(items)
  frame()
  assert.equal(light.position.y,ground)
})

test('举伞时伞尖从肩外绕过，手柄在伞面张合过程中跟随掌心',t=>{
  const {p,frame,items,rig,model,palm,gear}=setup(t)
  p.zone='yard'
  Object.assign(items.umbrella,{held:true,hanging:false})
  for(let i=0;i<8;i++){
    p.heading=i*Math.PI/4
    p.target=p.heading
    frame(.8)
    items.umbrella.on=true
    const shaft=model('walking umbrella')
    for(let j=0;j<42;j++){
      frame()
      const tip=shaft.localToWorld(new T.Vector3(0,118,0))
      const face=rig.head.localToWorld(new T.Vector3(0,112,0))
      assert.ok(tip.distanceTo(face)>25,'伞尖贴头 '+[i,j,tip.distanceTo(face)])
      if(gear.cover.w>0)assert.ok(shaft.position.distanceTo(palm(1))<1e-6)
    }
    items.umbrella.on=false
  }
})
