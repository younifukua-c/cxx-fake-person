import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Vector3} from 'three'
import {W,H} from '../src/render/lens.js'
import {freeLook} from '../src/ui/eye-look.js'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {eyeCamera}=await import('../src/render/eye-camera.js')
hook.deregister()

function view(){
  const eyes=eyeCamera()
  eyes.connect({x:706,y:350,heading:3.07,zone:'hall',height:225})
  eyes.track(0)
  return eyes
}

test('横移跨越整块画面也可转头，留在左右黑边连续转，停下时不回弹',()=>{
  const eyes=view(),control=freeLook(eyes)
  const point=x=>control.move({pointerType:'mouse'},x,H/2)
  const turn=action=>{
    const a=eyes.frame().heading
    action()
    const d=eyes.frame().heading-a
    return Math.atan2(Math.sin(d),Math.cos(d))
  }
  point(W/2)
  assert.ok(turn(()=>point(W*.24))<-.95)
  assert.ok(turn(()=>point(W*.76))>1.9)
  for(const side of [-1,1]){
    point(side<0?-80:W+80)
    for(let i=0;i<180;i++)assert.ok(side*turn(()=>control.step(1/60))>.04)
    control.stop()
    assert.equal(turn(()=>control.step(.15)),0)
  }
})

test('鼠标下的空间点在偏心缩放每一帧保持对齐，左右、俯仰、越过正负π均适用',()=>{
  for(const [u,v] of [[.15,.23],[.67,.39],[.92,.76],[.5,.5]]){
    const eyes=view(),cam=eyes.camera
    eyes.pan(0,v>.5?-200:145)
    eyes.track(.1)
    const pointer=new Vector3(2*u-1,1-2*v,.4)
    const mark=pointer.clone().unproject(cam)
    let frame=10
    for(const factor of [2,8,.5,1/6]){
      eyes.zoom(factor,W*u,H*v)
      for(let i=0;i<50;i++){
        eyes.track(++frame/60)
        const result=mark.clone().project(cam)
        assert.ok(Math.hypot(result.x-pointer.x,result.y-pointer.y)<1e-7)
      }
    }
    assert.equal(eyes.camera.zoom,1)
  }
})
