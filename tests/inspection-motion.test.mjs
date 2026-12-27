import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {study} from '../portrait-studio/portraits.js'
import {grip} from '../src/render/actor-contacts.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
// Only texture uploads and the tableware canvas are stubbed. Keep the game's
// actual leg, continuous trousers, piping, boot shells and foot solver.
T.TextureLoader.prototype.load=()=>new T.Texture()
globalThis.Path2D=class{rect(){} addPath(){}}
globalThis.document={createElement:()=>({getContext:()=>({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}
})})}
const {actorRig}=await import('../src/render/actor-rig.js')
const {legClothes,sleeves}=await import('../src/render/miniature-costume.js')
const {hikingTrousers}=await import('../src/render/inspection-trousers.js')
const {levelAnkle,fitBoot}=await import('../src/render/footwear.js')
const {form}=await import('../src/render/sculpt.js')
const {inspectionMotion}=await import('../src/render/inspection-motion.js')
const {inspectionHandoff}=await import('../src/render/inspection-handoff.js')
const {longPropPose}=await import('../src/render/long-prop.js')

const clothes={cut:(parent,key,rows,sign,fold=.036)=>{
  const mesh=form(parent,new T.MeshBasicMaterial(),rows,fold)
  const n=mesh.geometry.attributes.position.count
  mesh.geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2))
  const guide=new Float32Array(n*3)
  mesh.geometry.setAttribute('tailoring',new T.BufferAttribute(guide,3))
  return mesh
}}

function actor(id,split=false,fitMotion){
  // The close-up studies all share the same base topology.
  const rig=actorRig(new T.Group(),'gu')
  const {legs,foot}=study(id).values
  for(const limb of rig.limbs){
    const {thigh,shin,boot,sign}=limb
    limb.thumb=sleeves(limb,'gu',clothes).thumb
    legClothes(limb,clothes,true,!split)
    hikingTrousers(limb,split)
    thigh.rotation.x=-.065
    shin.rotation.x=.134
    thigh.rotation.z=.048*sign
    levelAnkle(thigh,shin,boot,sign*.12)
    fitBoot(thigh,shin,boot)
    thigh.position.y=.6*legs
    thigh.scale.y=1+thigh.position.y/(-shin.position.y-boot.position.y)
    boot.scale.setScalar(1+.0015*foot)
    boot.scale.y=(1+.00045*foot)/thigh.scale.y
    fitBoot(thigh,shin,boot)
  }
  rig.root.updateMatrixWorld(true)
  return {rig,motion:inspectionMotion({rig,fitMotion})}
}

function positions(node){
  return node.geometry.attributes.position
}
function local(vertex,node,space){
  return vertex.applyMatrix4(node.matrixWorld).applyMatrix4(space.matrixWorld.clone().invert())
}

// 柔软滚边的路径由样条插值，窄线另有 2.8 的侧向偏置。沿膝弯逐环
// 检查它与裤腿对应侧边的距离，端点随动也不能掩盖中段脱开。
function seamGap(cloth,seam){
  const {radialSegments:n,tubularSegments:m}=seam.geometry.parameters
  const side=positions(seam).getX(0)>0?16:48
  const edge=[]
  for(let i=side;i<positions(cloth).count;i+=64)edge.push(new T.Vector3().fromBufferAttribute(positions(cloth),i))
  let gap=0
  for(let i=0;i<=m;i++){
    const center=new T.Vector3()
    for(let j=0;j<n;j++)center.add(new T.Vector3().fromBufferAttribute(positions(seam),i*(n+1)+j))
    center.divideScalar(n)
    if(Math.abs(center.y+279)>120)continue
    let nearest=Infinity
    for(let j=1;j<edge.length;j++){
      const segment=new T.Line3(edge[j-1],edge[j])
      const q=segment.closestPointToPoint(center,true,new T.Vector3())
      nearest=Math.min(nearest,q.distanceTo(center))
    }
    gap=Math.max(gap,nearest)
  }
  return gap
}

function inspectLeg({thigh,shin,boot}){
  const cloth=thigh.children.find(o=>o.geometry?.attributes.tailoring)
  const seams=thigh.children.filter(o=>o.geometry?.type==='TubeGeometry'&&positions(o).getY(0)<shin.position.y)
  assert.equal(seams.length,4)
  const shaft=boot.children.find(o=>o.geometry?.attributes.color)
  const point=(node,i)=>local(new T.Vector3().fromBufferAttribute(positions(node),i),node,shin)
  const cuff=Array.from({length:64},(_,i)=>point(cloth,i))
  const piping=seams.map(node=>point(node,0))
  const top=point(shaft,positions(shaft).count-1)
  const original=positions(cloth).array.slice()
  function check(){
    const center=new T.Vector3()
    for(const [i,bound] of cuff.entries()){
      const q=point(cloth,i)
      assert.ok(q.distanceTo(bound)<.001,'裤口随小腿')
      center.add(q)
    }
    center.divideScalar(cuff.length)
    assert.ok(center.distanceTo(boot.position)<16,'裤口在踝骨周围')
    for(const [i,bound] of piping.entries()){
      assert.ok(point(seams[i],0).distanceTo(bound)<.001,'滚边与裤口同步')
      if(shin.rotation.x===Math.PI/2)assert.ok(seamGap(cloth,seams[i])<6,'坐姿膝弯侧缝贴合')
    }
    const rim=point(shaft,positions(shaft).count-1)
    assert.ok(rim.distanceTo(top)<5,'靴筒沿着小腿')
    assert.ok(rim.y-center.y>60,'靴口藏在裤管内')
  }
  return {check,reset:()=>assert.deepEqual(positions(cloth).array,original)}
}

test('端菜转身、行走、坐下时，观察裤脚和滚边一直跟随小腿，退出复原',()=>{
  const world=newHousehold(0,true)
  const studies=['mom','dad','gu'].map(id=>{
    const {rig,motion}=actor(id)
    return {rig,motion,p:world.people[id].person,legs:rig.limbs.map(inspectLeg)}
  })
  function check(){
    for(const {rig,motion,p,legs} of studies){
      assert.ok(motion(p,p.elapsed,{}))
      rig.root.updateMatrixWorld(true)
      for(const leg of legs)leg.check()
    }
  }
  // Moving the cutting board changes the walk to the stove.
  for(let i=0;i<1800&&world.people.mom.person.task!=='carry';i++){
    world.tick(1/60)
    if(i%36===0)check()
  }
  world.tick(.0021)
  assert.equal(world.people.mom.person.task,'carry')
  check()
  for(const {rig,motion,legs} of studies){
    for(const {thigh,shin,boot} of rig.limbs){
      thigh.rotation.set(-Math.PI/2,0,0)
      shin.rotation.x=Math.PI/2
      levelAnkle(thigh,shin,boot,0)
    }
    rig.drape(rig.limbs,0)
    rig.root.updateMatrixWorld(true)
    for(const leg of legs)leg.check()
    motion.reset()
    for(const leg of legs)leg.reset()
  }
})

test('分段裤管沿用原小腿节点，弯膝时不重复变形',()=>{
  const world=newHousehold(0,true)
  world.tick(.02)
  const {rig,motion}=actor('gu',true)
  const calf=rig.limbs[0].shin.children.find(o=>o.geometry?.attributes.tailoring)
  const original=positions(calf).array.slice()
  const p=world.people.gu.person
  assert.ok(motion(p,p.elapsed,{}))
  assert.deepEqual(positions(calf).array,original)
})

test('取下、递出和穿回外套时，持物手腕不被递衣动作带离握点',()=>{
  const world=newHousehold(0,true)
  world.tick(.02)
  const dad=world.people.dad.person
  const p={...dad,gait:{...dad.gait},daily:false,task:'idle',seatTask:null}
  const {rig,motion}=actor('dad',false,()=>rig.limbs[1].arm.rotation.set(0,0,0))
  const handoff=inspectionHandoff({rig,neck:rig.head,settle:side=>assert.equal(side,rig.limbs[0].sign)})
  const viewer=world.player.person
  for(const seat of [0,.5,1])for(let i=0;i<=40;i++){
    p.gait.seat=seat
    const progress=1-Math.abs(i-20)/20
    handoff.reset()
    rig.limbs[1].arm.rotation.set(-.32,.3,.42)
    const exchange={part:'coat',remove:true,progress,side:1,viewer}
    motion(p,p.elapsed,{},false,Math.min(1,progress/.67),exchange)
    assert.ok(rig.rifle.visible)
    handoff.pose(exchange)
    if(progress>=.7){
      assert.equal(rig.limbs[1].hand.userData.fabricGrip,0)
      if(progress<=.8)assert.equal(rig.limbs[0].hand.userData.fabricGrip,1)
      if(progress>=.95)assert.equal(rig.limbs[0].hand.userData.fabricGrip,0)
    }
    const palm=rig.limbs[1].hand.localToWorld(new T.Vector3(...grip))
    const held=rig.rifle.worldToLocal(palm)
    const target=new T.Vector3(65*longPropPose(seat).lap,0,0)
    assert.ok(held.distanceTo(target)<.01,JSON.stringify({seat,progress,held}))
  }
  handoff.reset()
  motion.reset()
})

test('家务接触和松手不被衣袖拟合覆盖',()=>{
  const world=newHousehold(0,true)
  world.tick(.02)
  const p={...world.people.mom.person,task:'idle',phase:1,
    active:{started:true,duration:1,homeReach:{x:765,y:245,h:80}}}
  let solved,joined
  function fitMotion(){
    const {arm,elbow}=rig.limbs[0]
    solved=arm.quaternion.clone()
    arm.rotation.set(0,0,0)
    elbow.rotation.x=-1.8
    elbow.userData.fitSleeve()
  }
  const {rig,motion}=actor('mom',false,fitMotion)
  const {elbow}=rig.limbs[0]
  elbow.userData.fitSleeve=()=>{joined=elbow.quaternion.clone()}
  for(const step of [0,.1,.2]){
    if(step)p.active=null
    p.elapsed+=step
    assert.ok(motion(p,p.elapsed,{}))
    assert.ok(rig.returnGrip)
    assert.ok(rig.limbs[0].arm.quaternion.angleTo(solved)<1e-6)
    assert.ok(elbow.quaternion.angleTo(joined)<1e-6)
  }
  motion.reset()
  assert.ok(!rig.returnGrip)
})
