import {registerHooks} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {household} from '../src/core/household.js'
import {W,H} from '../src/render/lens.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {sightLine,detailOrbit}=await import('../src/render/inspection-orbit.js')

test('交接临时对准双手，保持观察位置且恢复玩家的原始取景',()=>{
  const camera=new T.PerspectiveCamera(28,W/H,2,8000)
  const lens=detailOrbit(camera,()=>null),spine=new T.Group()
  spine.position.y=650
  lens.track({yaw:0,min:0,max:0})
  lens.cut()
  lens.apply()
  const pos=camera.position.clone(),before=camera.quaternion.clone(),fov=camera.fov
  const exchange={side:-1,progress:.82,part:'pack'}
  lens.exchangeFocus(spine,exchange)
  assert.ok(camera.position.equals(pos)&&camera.fov<fov&&camera.quaternion.angleTo(before)>.05)
  for(const option of [{focus:0,progress:1},{still:true},{progress:0}]){
    lens.apply()
    lens.exchangeFocus(spine,{...exchange,...option})
    assert.ok(camera.position.equals(pos)&&camera.quaternion.angleTo(before)<1e-6)
    assert.equal(camera.fov,fov)
  }
})

test('观察小图的取景标记随上身、全身和向下放大改变',()=>{
  const camera=new T.PerspectiveCamera(28,W/H,2,8000)
  const lens=detailOrbit(camera,()=>null)
  lens.apply()
  const [top,base]=lens.framing()
  assert.ok(top<=.05&&base<.45)
  lens.zoom(.37,W/2,H/2)
  lens.apply()
  assert.deepEqual(lens.framing(),[0,1])
  lens.zoom(5,W/2,H*.85)
  lens.apply()
  const [thigh,shoe]=lens.framing()
  assert.ok(thigh>.5&&shoe>thigh&&shoe<=1)
})

test('standing eye follows the actual pair, vertical drag changes only the gaze',()=>{
  const {people}=household(1)
  const height=people.zhou.person.height
  const cam=new T.PerspectiveCamera(28,W/H,2,8000)
  const orbit=detailOrbit(cam,()=>null)
  const line=id=>sightLine({height,subjectHeight:people[id].person.height})
  assert.ok(line('gu').delta<0&&line('mom').delta>line('dad').delta)
  for(const id of ['gu','mom','dad']){
    orbit.cut(false,0,false,line(id).eye)
    orbit.apply()
    const start=cam.position.clone(),q=cam.quaternion.clone()
    orbit.rotate(0,-5000)
    orbit.apply()
    assert.ok(cam.position.equals(start)&&cam.quaternion.angleTo(q)>.1)
    for(let i=0;i<24;i++){
      orbit.rotate(2*Math.PI/24/.005,500)
      orbit.apply()
      assert.equal(cam.position.y,start.y)
    }
    orbit.cut()
    orbit.apply()
    assert.equal(cam.position.y,start.y)
    orbit.zoom(.37,W/2,H/2)
    orbit.zoom(4,W/2,.87*H)
    orbit.apply()
    assert.ok(cam.position.y>=200&&cam.position.y<600)
  }
})
