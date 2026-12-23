import {registerHooks} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {household} from '../src/core/household.js'
import {W,H} from '../src/render/lens.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {sightLine,detailOrbit}=await import('../src/render/inspection-orbit.js')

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
