import {cupSource} from '../src/core/cup-sources.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {actorScale,depth} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
import {coatStand} from '../src/core/home-gear.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {stops} from '../src/core/room.js'
import {useWater} from '../src/core/drinking.js'
import {careForIvy} from '../src/core/window-ivy.js'
import {sillPlant} from '../src/core/step-over.js'
import {homeWindows} from '../src/core/home-windows.js'
import {W,H} from '../src/render/lens.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {eyeCamera}=await import('../src/render/eye-camera.js')
const {bindEyeBody,isEyeBody}=await import('../src/render/eye-body.js')
const {dress,sleeves,miniatureLeg}=await import('../src/render/miniature-costume.js')
const {form,oval,batchParts}=await import('../src/render/sculpt.js')
const {socket}=await import('../src/render/arm-reach.js')
const {locate}=await import('../src/render/estate-craft.js')
const {restingPose,onMattress}=await import('../src/render/bedroom-pose.js')
const {mattresses}=await import('../src/core/bedroom-layout.js')
const {estateGear}=await import('../src/render/estate-gear.js')
const {linen}=await import('../src/render/estate-textiles.js')
hook.deregister()

function wearer(){
  const game=newHousehold(34,true),p=game.player.person
  moveZone(game.player,'hall',[965,649],Math.PI/2)
  game.tick(1/60)
  const scene=new T.Scene(),node=new T.Group(),id=p.profile.appearance.model
  const rig=actorRig(node,id),eyes=eyeCamera(),{camera}=eyes
  const cloth=new T.MeshStandardMaterial({side:T.DoubleSide})
  const outfit={bootColor:0x472617,cut:(parent,key,rows,s,crease)=>form(parent,cloth,rows,crease)}
  const hair=oval(rig.head,0x241821,0,73,7,91,109,105)
  rig.drape=dress(rig.spine,rig.pelvis,id,outfit)
  const shoes=rig.limbs.map(l=>miniatureLeg(l,outfit))
  for(const limb of rig.limbs)limb.thumb=sleeves(limb,id,outfit).thumb
  batchParts(rig.root)
  bindEyeBody(node,rig)
  const list={opaque:[]},renderer={renderLists:{get:()=>list}},life={}
  eyes.connect(p)
  function mount(){
    eyes.track(p.elapsed)
    eyes.mount(scene,renderer,[node],[p],p.elapsed,{life})
    scene.updateMatrixWorld(true)
    list.opaque.length=0
    scene.traverseVisible(object=>{
      if(object.isMesh)list.opaque.push({object,material:object.material})
    })
  }
  function pose(hold){
    node.removeFromParent()
    node.position.set(0,0,0)
    node.scale.setScalar(1)
    rig.update(p,1/60)
    hold?.(rig.cupPose,1/60,p)
    if(p.bed)restingPose(rig,p)
    rig.pelvis.updateMatrix()
    shoes.forEach((step,i)=>step(p.gait.legs[i].lift))
    node.scale.setScalar(actorScale(p))
    locate(node,p.x,feet(p))
    onMattress(node,p)
    scene.add(node)
    mount()
  }
  return {scene,node,p,game,rig,camera,eyes,pose,mount,life,hair,cloth}
}

function visiblePart(node,camera,target){
  const direction=target?target.clone().sub(camera.position).normalize():camera.getWorldDirection(new T.Vector3())
  const ray=new T.Raycaster(camera.position,direction,camera.near,350)
  const meshes=[]
  node.traverseVisible(o=>{if(o.isMesh&&o.material.colorWrite)meshes.push(o)})
  for(const o of meshes)o.onBeforeRender(null,node.parent,camera,o.geometry,o.material)
  try{return ray.intersectObjects(meshes,false)[0]?.object}
  finally{for(const o of meshes)o.onAfterRender(null,node.parent,camera,o.geometry,o.material)}
}

test('第一人称用实际手掌到开关，颜面不盖住开关，手指和身体仍投影',()=>{
  const {node,p,game,rig,eyes,camera,pose,hair}=wearer()
  const mark={x:p.x,y:feet(p)+57*depth,h:129}
  const lever=new T.Vector3(mark.x,mark.h,mark.y/depth)
  const toggle=new T.Box3().setFromCenterAndSize(lever,new T.Vector3(3.6,3.6,6))
  game.player.perform('handleItem',.7,()=>{})
  p.active.homeReach=mark
  const pitch=Math.atan2(mark.h-p.height*.932,57)
  eyes.pan(0,(-.15-pitch)/.00222)
  let contact=0
  for(let i=0;i<60;i++){
    game.tick(1/60)
    if(!p.active)break
    pose()
    assert.ok(node.visible&&hair.visible&&hair.castShadow)
    assert.equal(hair.material.colorWrite,false)
    assert.equal(hair.material.depthWrite,false)
    const hand=rig.limbs[0].hand
    const palm=socket(hand)
    if(p.phase<.82*p.active.duration)continue
    assert.ok(toggle.containsPoint(palm),'掌心未碰到拨杆 '+palm.distanceTo(lever))
    assert.ok(hand.getObjectById(visiblePart(node,camera)?.id),'拨杆前方应能看见按动的手')
    const point=palm.project(camera)
    assert.ok(Math.abs(point.x)<.04&&Math.abs(point.y)<.04&&Math.abs(point.z)<1)
    assert.ok(hand.visible&&isEyeBody(camera,hand))
    for(const limb of rig.limbs){
      for(const finger of [...limb.fingers.slice(0,4),limb.thumb]){
        const pad=finger.children[0]
        assert.ok(finger.visible&&pad.castShadow&&pad.material.colorWrite)
      }
    }
    contact++
  }
  assert.ok(contact>4)
})

test('只跳过当前相机自己的身体与手持物，放下后可直接点，退场时还原共享材质',()=>{
  const {node,p,scene,rig,camera,eyes,life,pose,mount,cloth,hair}=wearer()
  const original=hair.material,shirt=node.getObjectByName('body'),before=shirt.onBeforeRender
  pose()
  const center=distance=>camera.getWorldDirection(new T.Vector3()).multiplyScalar(distance).add(camera.position)
  function object(name,d){
    const mesh=new T.Mesh(new T.BoxGeometry(8,8,8),new T.MeshStandardMaterial())
    mesh.name=name
    mesh.position.copy(center(d))
    scene.add(mesh)
    return mesh
  }
  const torch=object('field torch',58),wall=object('Switch pendant:lounge',80)
  const grip=object('grip',43)
  rig.limbs[0].hand.attach(grip)
  life.gear={flashlight:{held:true}}
  mount()
  assert.equal(eyes.hit(W/2,H/2)?.object,wall)
  assert.ok(isEyeBody(camera,torch)&&isEyeBody(camera,grip))
  assert.ok(!isEyeBody(new T.PerspectiveCamera(),torch))
  life.gear.flashlight.held=false
  mount()
  assert.equal(eyes.hit(W/2,H/2)?.object,torch)
  const mapped=shirt.onBeforeRender
  assert.notEqual(mapped,before)
  assert.equal(shirt.material,cloth)
  assert.equal(cloth.clippingPlanes,null)
  node.removeFromParent()
  assert.equal(shirt.onBeforeRender,before)
  assert.equal(shirt.material,cloth)
  assert.equal(hair.material,original)
  assert.ok(original.colorWrite&&original.depthWrite)
  pose()
  assert.equal(shirt.onBeforeRender,mapped)
})

test('坐姿看见腿和双手，躺下后不穿过自己的胸口，起床时恢复',()=>{
  const {p,node,rig,eyes,camera,pose}=wearer()
  p.seat='chair'
  p.gait.seat=1
  eyes.pan(0,1.33/.00222)
  pose()
  for(const {thigh,hand} of rig.limbs){
    assert.ok(thigh.visible&&thigh.children.some(m=>m.material?.colorWrite))
    assert.ok(hand.visible&&hand.children.some(m=>m.material?.colorWrite))
    assert.ok(hand.getObjectById(visiblePart(node,camera,socket(hand))?.id))
    const palm=socket(hand).project(camera)
    assert.ok(Math.abs(palm.x)<1&&Math.abs(palm.y)<1&&Math.abs(palm.z)<1,palm.toArray().join())
  }
  p.seat=null
  p.gait.seat=0
  p.bed={id:Object.keys(mattresses)[0],offset:0}
  pose()
  node.traverseVisible(mesh=>{
    if(mesh.isMesh)assert.ok(!mesh.material.colorWrite&&!mesh.material.depthWrite)
  })
  p.bed=null
  pose()
  assert.ok(node.getObjectByName('body').material.colorWrite)
})

test('按灯俯角看不到破开的衣领，低头仍能看见手臂和腿，投影与退出复原',()=>{
  const {node,scene,rig,eyes,camera,pose}=wearer()
  eyes.pan(0,.8/.00222)
  pose()
  const shirt=node.getObjectByName('body'),original=shirt.matrixWorld.clone()
  const begin=cam=>shirt.onBeforeRender(null,scene,cam,shirt.geometry,shirt.material)
  begin(new T.PerspectiveCamera())
  assert.ok(shirt.matrixWorld.equals(original))
  begin(camera)
  assert.ok(!shirt.matrixWorld.equals(original))
  const attr=shirt.geometry.attributes.position,v=new T.Vector3()
  for(let i=0;i<attr.count;i++){
    v.fromBufferAttribute(attr,i).applyMatrix4(shirt.matrixWorld).project(camera)
    assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))>1)
  }
  shirt.onAfterRender(null,scene,camera,shirt.geometry,shirt.material)
  assert.ok(shirt.matrixWorld.equals(original))
  begin(camera)
  node.removeFromParent()
  assert.ok(shirt.matrixWorld.equals(original))
  eyes.pan(0,.53/.00222)
  pose()
  let legs=0,arms=0
  for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){
    const part=visiblePart(node,camera,v.set(x*.3,y*.3,.5).unproject(camera))
    if(!part)continue
    if(rig.limbs.some(l=>l.thigh.getObjectById(part.id)))legs++
    if(rig.limbs.some(l=>l.arm.getObjectById(part.id)))arms++
  }
  assert.ok(arms&&legs)
})

test('门厅放下手臂时卷袖包住手肘，手腕不偏离末端',()=>{
  const {scene,rig,eyes,camera,pose}=wearer()
  eyes.pan(0,.8/.00222)
  pose()
  const v=new T.Vector3()
  for(const {arm,elbow,hand,sign} of rig.limbs){
    const top=arm.children.find(o=>o.isGroup&&o!==elbow).children[0]
    const forearm=elbow.children.find(o=>o.isMesh)
    const wrist=hand.getWorldPosition(new T.Vector3())
    for(const o of [top,forearm])o.onBeforeRender(null,scene,camera,o.geometry,o.material)
    v.copy(hand.position).applyMatrix4(forearm.matrixWorld)
    assert.ok(wrist.distanceTo(v)<1e-6)
    const local=top.matrixWorld.clone().invert().multiply(forearm.matrixWorld)
    const pos=forearm.geometry.attributes.position
    let under=0
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(local)
      if(v.y<-180)continue
      // Inner radius of the cuff from the second ring in sleeves().
      assert.ok(Math.hypot((v.x-19*sign)/49,v.z/53)<1)
      under++
    }
    assert.ok(under>0)
    for(const o of [top,forearm])o.onAfterRender(null,scene,camera,o.geometry,o.material)
  }
})

test('穿脱雨衣时帽兜不挡镜头，仍有投影，放回后可看、可点',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const {node,scene,p,life,mount,camera,pose,eyes}=wearer()
  const items=coatStand(life)
  const gear=estateGear({scene,surfaces:{wood:new T.MeshStandardMaterial(),linen:linen()}})
  function frame(time){
    pose()
    gear(life,p,time)
    gear.mount(node,p)
    mount()
  }
  eyes.pan(0,.8/.00222)
  Object.assign(items.raincoat,{held:true,on:true,hanging:false})
  frame(0)
  const raincoat=scene.getObjectByName('waxed raincoat')
  const hood=raincoat.children[0].children[1],hat=[]
  hood.traverseVisible(o=>{if(o.isMesh)hat.push(o)})
  assert.ok(raincoat.visible&&hat.length&&hat.some(o=>o.castShadow))
  assert.ok(hat.every(o=>isEyeBody(camera,o)&&!o.material.colorWrite&&!o.material.depthWrite))
  assert.equal(visiblePart(raincoat,camera),undefined)
  items.raincoat.on=false
  for(let i=1;i<=12;i++){
    frame(i/10)
    assert.ok(!visiblePart(raincoat,camera),'雨衣遮住了脱下过程的第 '+i+' 帧')
  }
  assert.ok(hat.every(o=>o.material.colorWrite))
  Object.assign(items.raincoat,{held:false,on:false,hanging:true})
  frame(1.9)
  assert.ok(hat.every(o=>!isEyeBody(camera,o)&&o.material.colorWrite))
})

test('南窗俯身时能看见盆口、杯沿、水流与触土的手，起身还原眼位',async t=>{
  const hooks=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
  const old=globalThis.document
  t.after(()=>{hooks.deregister();if(old)globalThis.document=old;else delete globalThis.document})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},{get:(o,k)=>o[k]??(()=>ctx)})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const {cupPose,drinkingHand}=await import('../src/render/cup-motion.js')
  const {estateCraft,ground,group}=await import('../src/render/estate-craft.js')
  const {hangCurtains}=await import('../src/render/hearth-curtains.js')
  const {wall:[a,b,u,v],x,width,high,low}=homeWindows.loungeWindow
  const wall=new T.Line3(new T.Vector3(a,0,b/depth),new T.Vector3(u,0,v/depth))
  const room=new T.Scene(),craft=estateCraft(room),front=ground(room,a,b)
  craft.surfaces.linen=linen()
  front.rotation.y=Math.atan2((b-v)/depth,u-a)
  const inside=group(front,x)
  inside.rotation.y=Math.PI
  hangCurtains(craft,inside,0,high+13,width,low)
  craft.flush()
  room.updateMatrixWorld(true)
  function clear(camera,point){
    const delta=point.clone().sub(camera.position),far=delta.length()
    const ray=new T.Raycaster(camera.position,delta.normalize(),camera.near,far)
    assert.equal(ray.intersectObject(room,true).length,0,'窗帘挡住盆口或手')
  }
  const pot=new T.Vector3(sillPlant.x,sillPlant.soilHeight,sillPlant.y/depth)
  for(const pour of [false,true]){
    const {node,game,rig,camera,p,pose,eyes}=wearer()
    const actor=game.player,s=estate(game),hold=drinkingHand(rig,rig.limbs[0].thumb)
    initLife(s,game)
    for(const q of game.all)q.absent=q!==p
    if(pour){
      moveZone(actor,'hall',stops.mother,0)
      assert.equal(useWater(s,p,'take','cup1'),null)
      moveZone(actor,'hall',cupSource('basin').at,0)
      assert.equal(useWater(s,p,'fill','basin'),null)
    }
    moveZone(actor,'hall',[719,744],Math.PI/2)
    eyes.connect(p)
    eyes.pan(0,.93/.00222)
    let frames=0,done=false,rest=0
    careForIvy(s,actor,()=>{done=true})
    for(let i=0;i<650&&rest<60;i++){
      game.tick(1/60)
      rig.cupPose=cupPose(p,s.life.drinking.cups)
      pose(hold)
      const foot=camera.position.clone().setY(0)
      assert.ok(wall.closestPointToPoint(foot,true,new T.Vector3()).distanceTo(foot)>47)
      if(done){
        rest++
        if(pour&&rest<=12){
          assert.ok(!visiblePart(node,camera,pot))
          let covered=0
          for(let k=0;k<12;k++){
            const a=k*Math.PI/6,r=sillPlant.radius-2
            const rim=pot.clone().add(new T.Vector3(r*Math.sin(a),0,r*Math.cos(a)))
            const seen=visiblePart(node,camera,rim)
            if(seen&&rig.limbs.some(limb=>limb.thigh.getObjectById(seen.id)))covered++
          }
          assert.ok(covered<=2)
        }
        continue
      }
      if(!p.active?.started)continue
      const phase=p.phase/p.active.duration
      if(pour?phase<.45||phase>.67:phase<.8)continue
      const centre=pot.clone().project(camera)
      assert.ok(camera.position.y<120&&Math.max(Math.abs(centre.x),Math.abs(centre.y))<.25)
      clear(camera,pot)
      clear(camera,socket(rig.limbs[0].hand))
      const hit=point=>visiblePart(node,camera,point)
      if(pour){
        const stream=node.getObjectByName('Water from cup')
        const pos=stream.geometry.attributes.position
        const point=i=>stream.localToWorld(new T.Vector3().fromBufferAttribute(pos,i))
        assert.ok(stream.visible&&!hit(pot))
        const mouth=point(0),cup=rig.spine.children.at(-1)
        clear(camera,mouth)
        assert.ok(cup.getObjectById(hit(mouth)?.id))
        assert.ok(Math.abs(mouth.project(camera).y)<.35)
        assert.equal(hit(point(Math.floor(pos.count*.76))),stream)
      }else{
        const hand=rig.limbs[0].hand
        assert.ok(hand.getObjectById(hit(socket(hand))?.id))
      }
      frames++
    }
    assert.ok(done&&frames>=12)
    assert.ok(camera.position.distanceTo(new T.Vector3(p.x,p.height*.932,feet(p)/depth))<.01)
  }
})
