import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {depth} from '../src/core/country-space.js'
import {bathroomEntry} from '../src/core/estate-layout.js'
import {familyBasin,bathroom} from '../src/core/wash-layout.js'
import {feet} from '../src/core/walk-plane.js'

const hook=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {bathMirrors}=await import('../src/render/eye-mirrors.js')
const {bindEyeBody,mountEyeBody}=await import('../src/render/eye-body.js')
hook.deregister()

function house(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,16/9,1.7,7200)
  function group(parent,name){
    const o=new T.Group()
    o.name=name
    parent.add(o)
    return o
  }
  function mirror(name,{origin:[x,y],yaw},z){
    const vanity=group(scene,'basin')
    vanity.position.set(x,0,y/depth)
    vanity.rotation.y=yaw
    const frame=group(vanity,name)
    frame.position.set(0,185,z)
    return frame
  }
  const family=mirror('Family mirror',familyBasin,-6),shared=mirror('Vanity mirror',bathroom.basin,0)
  const yard=group(scene,'Courtyard'),player=group(scene,'wearer')
  const spine=group(player,'spine'),head=group(spine,'head')
  const skin=new T.MeshStandardMaterial(),face=new T.Mesh(new T.SphereGeometry(11),skin)
  head.add(face)
  bindEyeBody(player,{head,spine})
  const person={zone:'hall',height:225}
  const draw=bathMirrors(scene)
  const renderTarget={},frames=[]
  const renderer={
    domElement:{width:1280,height:720},shadowMap:{autoUpdate:true,needsUpdate:true},
    target:renderTarget,face:3,level:2,
    getRenderTarget(){return this.target},
    getActiveCubeFace(){return this.face},
    getActiveMipmapLevel(){return this.level},
    setRenderTarget(target,face=0,level=0){Object.assign(this,{target,face,level})},
    render(world,virtual){
      assert.equal(world,scene)
      assert.equal(face.material,skin)
      assert.equal(yard.visible,false)
      assert.equal(scene.getObjectByName('Mirror glass').visible,false)
      assert.deepEqual(this.shadowMap,{autoUpdate:false,needsUpdate:false})
      assert.notEqual(virtual,camera)
      assert.ok(this.target.isWebGLRenderTarget)
      assert.ok(this.target.width<=2048&&this.target.height<=2048)
      frames.push({target:this.target,virtual})
    }
  }
  function move(frame,offset=0,zoom=1){
    const [x,y]=frame===family?familyBasin.at:bathroomEntry.mirror
    camera.position.set(x+offset,209,feet({x,y,zone:'hall'})/depth)
    camera.lookAt(frame.localToWorld(new T.Vector3(0,0,13.16)))
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    player.position.copy(camera.position)
    mountEyeBody(camera,player,person,{})
    scene.updateMatrixWorld(true)
  }
  function render(now){
    const mask=face.material,rotation=player.quaternion.clone(),main=camera.matrixWorld.clone()
    assert.equal(mask.colorWrite,false)
    try{draw(renderer,camera,person,now)}
    finally{
      assert.equal(face.material,mask)
      assert.equal(yard.visible,true)
      assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
      assert.equal(renderer.target,renderTarget)
      assert.equal(renderer.face,3)
      assert.equal(renderer.level,2)
      assert.ok(camera.matrixWorld.equals(main)&&player.quaternion.equals(rotation))
    }
  }
  move(family)
  return {camera,move,render,renderer,frames,person,scene,family,shared}
}

test('主卫和公卫镜面离轴反射与玻璃边界、镜中左右和实际人物位置一致',()=>{
  const {camera,move,render,frames,scene,family,shared}=house()
  for(const [i,frame] of [family,shared].entries()){
    move(frame,11)
    render(i*100)
    const pane=scene.getObjectByName('Mirror glass')
    assert.ok(pane.visible&&pane.parent===frame)
    const {virtual,target}=frames[i]
    assert.equal(target,frames[0].target)
    const uv=pane.geometry.attributes.uv
    assert.equal(uv.getX(0),1)
    const pupil=frame.worldToLocal(camera.position.clone())
    const image=frame.worldToLocal(virtual.position.clone())
    assert.ok(Math.abs(pupil.x-image.x)<1e-5&&Math.abs(pupil.y-image.y)<1e-5)
    assert.ok(Math.abs((pupil.z+image.z)/2-13.16)<1e-5)
    for(const x of [-1,1])for(const y of [-1,1]){
      const edge=pane.localToWorld(new T.Vector3(x/2,y/2,0)).project(virtual)
      assert.ok(edge.distanceTo(new T.Vector3(-x,y,-1))<1e-5)
    }
    const behind=frame.localToWorld(new T.Vector3(0,0,11)).project(virtual)
    assert.ok(behind.z< -1)
  }
})

test('近景只裁入屏玻璃，按像素分档，限制频率，离开浴室即释放目标',()=>{
  const {camera,renderer,move,render,frames,person,scene,family}=house()
  render(0)
  const pane=scene.getObjectByName('Mirror glass')
  const target=frames[0].target
  assert.ok(target.width<=512&&target.height<=512)
  assert.equal(pane.scale.x,64)
  for(let i=1;i<67;i++)render(i)
  assert.equal(frames.length,1)
  Object.assign(renderer.domElement,{width:7680,height:4320})
  move(family,0,12)
  render(80)
  assert.equal(frames.length,2)
  assert.ok(pane.scale.x<64&&pane.scale.y<82)
  assert.deepEqual([target.width,target.height],[2048,2048])
  camera.rotateY(Math.PI)
  camera.updateMatrixWorld(true)
  render(160)
  assert.equal(frames.length,2)
  assert.equal(pane.visible,false)
  let released=false
  target.addEventListener('dispose',()=>released=true)
  person.zone='yard'
  render(180)
  assert.ok(released&&!pane.parent&&!pane.material.map)
})

test('背墙、远景、隐藏门墙和隐私期间不触发镜面，离屏异常也恢复主相机和头部',()=>{
  const {camera,renderer,move,render,frames,person,family}=house()
  for(const [i,d] of [-1,375].entries()){
    camera.position.copy(family.localToWorld(new T.Vector3(0,0,d)))
    camera.lookAt(family.localToWorld(new T.Vector3(0,0,13.16)))
    camera.updateMatrixWorld(true)
    render(i*100)
  }
  move(family)
  family.parent.visible=false
  render(200)
  family.parent.visible=true
  person.private=true
  render(300)
  assert.equal(frames.length,0)
  person.private=false
  const draw=renderer.render
  renderer.render=()=>{throw Error('simulated failure')}
  assert.throws(()=>render(400),/simulated failure/)
  renderer.render=draw
  render(500)
  assert.equal(frames.length,1)
})
