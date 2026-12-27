import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {W,H} from '../src/render/lens.js'
import {roomPoints} from '../src/core/interaction-range.js'
import {mattresses} from '../src/core/bedroom-layout.js'
import {yardOrigin} from '../src/core/property-space.js'
import {depth} from '../src/core/gait.js'

const hook=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {eyeTarget}=await import('../src/render/eye-target.js')
const {bindEyeBody,mountEyeBody}=await import('../src/render/eye-body.js')
const {project}=await import('../src/render/estate-craft.js')
const {eyeActions}=await import('../src/ui/eye-actions.js')
const {porchDoor}=await import('../src/render/porch-door.js')
hook.deregister()

function model(parent,name,x=0,y=0,z=0){
  const node=new T.Group()
  node.name=name
  node.position.set(x,y,z)
  parent.add(node)
  return node
}
function box(node,x=0,y=0,z=0,w=30,h=30,d=2){
  const object=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial())
  object.position.set(x,y,z)
  node.add(object)
  return object
}
function fixture(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,W/H,1,7200)
  const eyes=eyeTarget(camera),people=new Map(),events=[]
  const actor={person:{zone:'hall'},go:p=>events.push(p)}
  const life={inspect:id=>events.push(id),menu:{known:id=>id!=='exit'&&Object.hasOwn(roomPoints,id),close(){}},
    cross(zone,run){events.push(zone);run()}}
  const fixtures=[{id:'pendant:entry'}]
  const visit={showActions(){}},props={cancel(){},fixtures}
  const event=id=>events.push(id)
  life.farm={use:event}
  const gear={flashlight:{id:'flashlight'}}
  const home={approach:item=>event(item.id)}
  const actions=eyeActions({eyes},{life:{gear}},actor,{life,visit,walkTo:event,sitHere:event,home,props})
  function cast(from,to){
    scene.updateMatrixWorld(true)
    camera.position.set(...from)
    camera.lookAt(...to)
    camera.updateMatrixWorld(true)
    const list={opaque:[],transparent:[]}
    scene.traverseVisible(object=>{
      if(object.isMesh)list[object.material.transparent?'transparent':'opaque'].push({object,material:object.material})
    })
    eyes.attach(scene,{renderLists:{get:()=>list}},people)
    const hit=eyes.hit(W/2,H/2)
    assert.ok(hit)
    return hit
  }
  return {scene,actor,camera,gear,fixtures,people,events,cast,sighted:eyes.sighted,direct:actions.direct}
}

test('近看容许摆臂间的窄缝，但不绕过近处立柱或在两人间猜测',()=>{
  const {scene,people,cast,sighted}=fixture()
  const dad=model(scene,'Dad',0,130,-310)
  const arm=box(dad,-9,0,0,8)
  const side=box(dad,9,0,0,8)
  people.set('dad',dad)
  box(scene,0,130,-600,120,120)
  const aim=()=>cast([0,130,0],[0,130,-300])
  assert.equal(aim().id,undefined)
  assert.equal(sighted(),'dad')
  const post=box(scene,0,130,-145,3,100)
  aim()
  assert.equal(sighted(),undefined)
  post.visible=false
  people.set('mom',side)
  side.removeFromParent()
  scene.add(side)
  side.position.set(9,130,-310)
  aim()
  assert.equal(sighted(),undefined)
  arm.position.x=0
  aim()
  assert.equal(sighted(),'dad')
})

test('第一人称取料看实际命中的架子和料槽，隔墙不触发，也不把楼上库存当楼下',()=>{
  const {scene,cast,direct,events}=fixture()
  const rack=model(scene,'Winter hay roll',0,120,-100)
  box(rack)
  const wall=box(scene,0,120,-50)
  const click=()=>direct(cast([0,120,0],[0,120,-100]))
  click()
  assert.deepEqual(events,[])
  wall.visible=false
  for(const name of ['Winter hay roll','Hay allowance 1','Loft hay 2','Loft ladder','Feed bin','Split kindling',
    'Axe stand','Stores ledger','Tied parcel','Cattle manger','Hen nest','Scattered kernels']){
    rack.name=name
    click()
  }
  assert.deepEqual(events,['straw','straw','loft','ladder','grain','wood','fieldaxe','stores','parcel','manger','eggs','scatter'])
})

test('前门在物品菜单中没有入口，点实体门扇依然能从门厅出入',()=>{
  const {scene,actor,cast,direct,events}=fixture()
  porchDoor({scene,beam:(p,k,c,...size)=>box(p,...size),rod(){},oval(){}})
  const frame=scene.getObjectByName('Porch threshold')
  const world=(x,h,z)=>frame.localToWorld(new T.Vector3(x,h,z)).toArray()
  for(const side of [-1,1]){
    actor.person.zone=side<0?'hall':'yard'
    const hit=cast(world(0,207,side*175),world(-36,147,0))
    assert.equal(hit.names[0],'Front door')
    assert.equal(direct(hit),true)
  }
  assert.deepEqual(events,['exit','home'])
})

test('实体墙、玻璃与前景开关分别遮住同方向人物，拉起窗扇后才能点到人',()=>{
  const {scene,cast,direct,people,events}=fixture()
  const person=model(scene,'Dad',0,130,-160)
  box(person)
  people.set('dad',person)
  const wall=model(scene,'Office',0,130,-60)
  box(wall)
  const window=model(scene,'familyWindow',0,130,-100)
  window.userData.windowId='familyWindow'
  const pane=box(model(window,'familyWindow lower sash'))
  Object.assign(pane.material,{transparent:true,opacity:.16,depthWrite:false})
  const plate=model(wall,'Switch pendant:entry',0,0,4)
  plate.userData.lightId='pendant:entry'
  box(plate)
  const click=()=>assert.equal(direct(cast([0,130,0],[0,130,-160])),true)
  click()
  plate.visible=false
  click()
  assert.deepEqual(events,['pendant:entry'])
  wall.visible=false
  click()
  pane.position.y+=64
  click()
  assert.deepEqual(events,['pendant:entry','familyWindow','dad'])
})

test('共用名称的双床、沐浴露、厨房水槽与电筒按真实模型命中',()=>{
  const {scene,cast,direct,events}=fixture()
  function click(chain,x=0){
    const target=chain.reduce((p,name)=>model(p,name),scene)
    target.position.set(x,95,-84)
    box(target)
    assert.equal(direct(cast([x,95,0],[x,95,-85])),true)
    scene.clear()
  }
  click(['Second bedroom','Bed'],mattresses.ownBed.axis)
  click(['Second bedroom','Bed'],mattresses.spareBed.axis)
  click(['En suite bathtub','Body wash'])
  click(['Bathtub','Body wash'])
  click(['Family washstand','Family mirror'])
  click(['Farmhouse kitchen','Kitchen double sink','Washing bowl'])
  click(['field torch'])
  assert.deepEqual(events,['ownBed','spareBed','primaryGel','gel','primaryMirror','basin','flashlight'])
})

test('正门外的木廊地面使用院落原点，院子里的设施保留户外交互',()=>{
  const {scene,cast,direct,events}=fixture()
  const [x,y]=yardOrigin
  const porch=model(scene,'Entry porch',x+510,0,(y+440)/depth)
  box(porch,0,-3,0,100,6,100)
  const z=porch.position.z
  const hit=cast([x+510,180,z+16],[x+510,0,z])
  assert.equal(direct(hit),true)
  assert.equal(events[0],'yard')
  assert.ok(Math.hypot(events[1][0]-510,events[1][1]-440)<.01)
  const field=model(scene,'Courtyard')
  box(model(field,'Hayloft'),0,130,-80)
  assert.equal(direct(cast([0,130,0],[0,130,-80])),false)
})

test('主角的袖子和手上电筒让出视线，放下电筒后同一条射线可以重新拿取',()=>{
  const {scene,actor,camera,gear,cast,direct,events}=fixture()
  const body=model(scene,'Player')
  const head=model(body,'Head'),spine=model(body,'Spine')
  box(model(spine,'Sleeve'),0,130,-30)
  box(model(scene,'field torch'),0,130,-50)
  box(model(scene,'Kitchen refrigerator'),0,130,-110)
  bindEyeBody(body,{head,spine})
  for(const held of [true,false]){
    gear.flashlight.held=held
    mountEyeBody(camera,body,actor.person,{gear})
    direct(cast([0,130,0],[0,130,-100]))
  }
  assert.deepEqual(events,['fridge','flashlight'])
})

test('灯座、蜡烛和拉绳依赖自己的组件，灯火旁的壁炉仍可单独操作',()=>{
  const {scene,cast,direct,events,fixtures}=fixture()
  const fireplace=model(scene,'Fire surround',0,0,-160)
  const lamp=new T.PointLight(0xffad53,2500,96)
  lamp.position.set(0,195,0)
  fireplace.add(lamp)
  const [u,v]=project(lamp.getWorldPosition(new T.Vector3()))
  fixtures.push({id:'candle',u,v})
  box(fireplace,0,181,0)
  box(fireplace,0,64,0)
  box(model(scene,'westWindow pulls',0,120,-160))
  for(const h of [181,64,120])direct(cast([0,h,0],[0,h,-160]))
  assert.deepEqual(events,['candle','stove','westWindow'])
})
