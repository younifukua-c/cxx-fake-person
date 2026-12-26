import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {actorScale} from '../src/core/gait.js'
import {centimeters} from '../src/core/home-scale.js'
import {bedrooms,mattresses,bedLength,mattressTop,bedsideTop,bedroomItems,lampPullDepth} from '../src/core/bedroom-layout.js'
import {moveZone} from '../src/core/grounds.js'
import {feet} from '../src/core/walk-plane.js'
import {storageGrip} from '../src/core/bedroom-storage.js'
import {restingPose,onMattress} from '../src/render/bedroom-pose.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {ground,depth,project,locate}=await import('../src/render/estate-craft.js')
const {handleSocket}=await import('../src/render/house-reach.js')
const {bed}=await import('../src/render/estate-rooms.js')
const {wardrobe}=await import('../src/render/bedroom-furniture.js')
const {dailyPortraits}=await import('../src/render/miniature-portrait.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {dress,miniatureLeg,sleeves}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')

function furnished(id){
  const room=mattresses[id].room,{wall:[x,y],yaw,wardrobe:axis}=bedrooms[room]
  const scene=new T.Scene(),wall=ground(scene,x,y),steps=[]
  wall.rotation.y=yaw
  let lamp,knob,quilt,top,closetTop=0
  const a={scene,shade(){},rod(){},
    beam(p,kind,color,x,y,z,w,h,d){
      if(p.name==='Bed'&&kind==='linen')top=y+h/2
      if(p.name===room+' wardrobe')closetTop=Math.max(closetTop,y+h/2)
    },
    oval(p,kind,color,x,y,z,w){
      if(p.name===room+'Drawer grip')knob=()=>p.localToWorld(new T.Vector3(x,y,z))
    },
    piece(p,g,kind,color,x,y,z){
      if(kind==='bulb')lamp=p.localToWorld(new T.Vector3(x,y,z))
      if(g.type==='PlaneGeometry')quilt=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
    }}
  bed(a,wall,id,steps)
  steps.push(wardrobe(a,wall,room,axis))
  scene.updateMatrixWorld(true)
  return {room,steps,lamp,knob,quilt,top,closetTop,frame:wall.getObjectByName('Bed')}
}

test('实际床顶、衣柜和床头灯以米为标尺，抽屉推拉两端对齐伸手位置，灯键兼容旧档',()=>{
  for(const id of Object.keys(mattresses)){
    const {room,steps,lamp,knob,top,closetTop,frame}=furnished(id)
    assert.equal(top,centimeters(49))
    assert.equal(closetTop,centimeters(188))
    if(id==='spareBed')continue
    const bulb=frame.children.find(c=>c.isPointLight)
    assert.equal(bulb.userData.id,room==='family'?'lamp:361:115:91':'lamp:1122:38:91')
    assert.ok(bulb.getWorldPosition(new T.Vector3()).distanceTo(lamp)<=1)
    assert.equal(lamp.y,bedsideTop+40)
    const [,,x,y]=bedroomItems[room+'Light'].icon,[u,v]=project(lamp)
    assert.ok(Math.hypot(u-x,v-y)<1e-6)
    const drawer=room+'Drawer'
    for(const [time,open] of [[0,false],[.5,true],[1,false]]){
      const bedrooms={open:{[drawer]:open}}
      steps[1](time,bedrooms)
      const {x,y,h}=storageGrip({bedrooms},drawer,open?'close':'open')
      assert.ok(knob().distanceTo(new T.Vector3(x,h,y/depth))<1e-6)
    }
  }
})

test('两间卧室的拉绳、柜门及抽屉实际移动时，三种身高的握点都跟随',()=>{
  for(const bedId of ['familyBed','ownBed']){
    const {frame,room,steps}=furnished(bedId)
    const {foot,table}=bedrooms[room]
    for(const kind of ['Drawer','Closet','Light']){
      const id=room+kind,handle=frame.parent.getObjectByName(id+' grip')
      const light=kind==='Light'
      for(const open of light?[false]:[false,true])for(const size of [.92,1,1.08]){
        const w=newHousehold(0,true),p=w.player.person,state={open:{[id]:open}}
        const [x,y]=foot(table,lampPullDepth)
        const grip=light?{x,y}:storageGrip({bedrooms:state},id,open?'close':'open')
        p.height*=size
        moveZone(w.player,'hall',bedroomItems[id].at,0)
        w.player.face({x:grip.x,y:p.y+grip.y-feet(p)})
        for(let i=0;i<60;i++)w.tick(1/60)
        const node=locate(new T.Group(),p.x,feet(p)),rig=actorRig(node,p.profile.appearance.model)
        p.task='handleItem'
        p.active={fixture:id,opening:!open,task:p.task,started:true,homeReach:{moving:true},duration:1}
        let maxError=0,travel=0,initial
        for(let i=0;i<=60;i++){
          p.phase=i/60
          for(const fn of steps)fn(p.phase,state,[p])
          node.scale.setScalar(1)
          rig.update(p,1/60)
          node.scale.setScalar(actorScale(p))
          rig.root.updateWorldMatrix(true,true)
          const pos=handle.getWorldPosition(new T.Vector3())
          initial??=pos
          travel=Math.max(travel,initial.distanceTo(pos))
          if(i>=16&&i<=55)maxError=Math.max(maxError,handleSocket(rig.limbs[0].hand).distanceTo(pos))
        }
        assert.ok(maxError<centimeters(1),id+' '+size+' '+maxError)
        assert.ok(Math.abs(travel-({Drawer:23,Closet:50,Light:3.3})[kind])<.01)
      }
    }
  }
})

function pose(person,makeHead){
  const node=new T.Group(),rig=actorRig(node,person.id)
  const {head,spine,pelvis,limbs}=rig
  const fabric=new T.MeshStandardMaterial()
  fabric.userData.dailyTailoring=true
  const outfit={cut:(parent,key,rings,sign,fold)=>form(parent,fabric,rings,fold)}
  rig.drape=dress(spine,pelvis,person.id,outfit)
  const soles=limbs.map(l=>miniatureLeg(l,outfit))
  for(const l of limbs)sleeves(l,person.id,outfit)
  const sheet=new Uint8Array()
  rig.expression=makeHead(head,person.id,{0:sheet,1:sheet,dad:sheet,mom:sheet})
  rig.update(person,1/60)
  // Simulate restoring a sleeping save on a rig previously in a chair.
  pelvis.position.set(8,375,-155)
  node.scale.setScalar(actorScale(person))
  restingPose(rig,person)
  pelvis.updateMatrix()
  soles.forEach((plant,i)=>plant(person.gait.legs[i].lift))
  onMattress(node,person)
  return {node,rig}
}

function peak(root){
  const sample=new T.Vector3(),highest=new T.Vector3(0,-Infinity,0)
  root.traverseVisible(o=>{
    if(!o.isMesh)return
    const pos=o.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      sample.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld)
      if(sample.y>highest.y)highest.copy(sample)
    }
  })
  return highest
}

test('直立身高不因上床改变，三人从旧坐姿恢复后头落枕上、双脚不抵床尾、被子盖住衣物',async t=>{
  t.mock.method(globalThis,'fetch',async path=>({ok:true,json:async()=>JSON.parse(readFileSync('public'+path))}))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const makeHead=await dailyPortraits(),world=newHousehold(2,true)
  world.tick(.02)
  const parents=world.all.filter(p=>p.id==='mom'||p.id==='dad')
  parents.forEach((p,i)=>{p.bed={id:'familyBed',offset:i?44:-44}})
  world.player.person.bed={id:'ownBed',offset:0}
  for(const p of [world.player.person,...parents]){
    p.zone='hall'
    p.bedPose=1
    const {frame,steps,quilt}=furnished(p.bed.id)
    steps[0](0,{},world.all)
    const {node,rig}=pose(p,makeHead)
    node.applyMatrix4(frame.matrixWorld.clone().invert())
    node.updateMatrixWorld(true)
    assert.ok(Math.abs(node.scale.x-actorScale(p))<1e-6)
    const head=new T.Box3().setFromObject(rig.head,true)
    assert.ok(head.min.z>7&&head.max.z<50)
    assert.ok(head.min.y>mattressTop&&head.min.y<mattressTop+17)
    const body=rig.spine.getObjectByName('body')
    const back=new T.Box3().setFromObject(body,true).min.y
    assert.ok(Math.abs(back-mattressTop)<centimeters(4),p.id)
    const boots=rig.limbs.map(l=>l.boot)
    for(const boot of boots)assert.ok(new T.Box3().setFromObject(boot,true).max.z<bedLength-4)
    for(const part of [body,...boots]){
      const high=peak(part)
      const ray=new T.Raycaster(high,new T.Vector3(0,1,0))
      assert.ok(ray.intersectObject(quilt)[0]?.distance<25,p.id)
    }
  }
})
