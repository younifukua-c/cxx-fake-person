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

test('低帧停顿不会补转一大段，鼠标从边缘往回收时立即拿回方向',()=>{
  const eyes=view(),control=freeLook(eyes)
  const point=x=>control.move({pointerType:'mouse'},x*W,H*.6)
  point(.5);point(.99)
  const before=eyes.frame().heading
  control.step(.15)
  const turn=eyes.frame().heading-before
  assert.ok(turn>0&&turn<.1)
  point(.98)
  const corrected=eyes.frame().heading
  assert.ok(corrected<before+turn)
  control.step(.1)
  assert.equal(eyes.frame().heading,corrected)
})

test('第一人称底栏整行停止转动，跨过相机和黑边再移回场景不补转',()=>{
  const pans=[],control=freeLook({pan:(...args)=>pans.push(args)})
  const point=(x,y)=>control.move({pointerType:'mouse'},x*W,y*H)
  for(const side of [-.04,1.04]){
    point(side,.6)
    control.step(.1)
    assert.ok(pans.length)
    pans.length=0
    for(const [x,y] of [[side,.90],[.62,.97],[.97,.95],[1-side,1.1]]){
      point(x,y)
      control.step(1)
    }
    point(.5,.6)
    assert.equal(pans.length,0)
    point(.51,.61)
    assert.equal(pans.length,1)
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
