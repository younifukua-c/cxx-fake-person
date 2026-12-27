import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {depth} from '../src/core/country-space.js'
import {level} from '../src/core/room.js'
import {homeWindows} from '../src/core/home-windows.js'
import {passage} from '../src/core/bedroom-passages.js'
import {clearBoot,sillPlant} from '../src/core/step-over.js'

const hooks=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {windowPlanter}=await import('../src/render/eye-planter.js')
const {estateCraft}=await import('../src/render/estate-craft.js')
hooks.deregister()
const {x,y,radius,height}=sillPlant

test('南窗常春藤落地，叶尖低于跨步高度，花盆避开窗、拉绳和开窗站位',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const document=globalThis.document
  t.after(()=>{if(document)globalThis.document=document;else delete globalThis.document})
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},
    {get:(obj,key)=>key in obj?obj[key]:()=>ctx})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene(),a=estateCraft(scene)
  const pot=windowPlanter(a,scene)
  a.flush()
  scene.updateMatrixWorld(true)
  assert.deepEqual(pot.position.toArray(),[x,0,y/depth])
  const box=new T.Box3().setFromObject(pot)
  assert.ok(Math.abs(box.min.y)<.01)
  assert.ok(box.max.y<=height&&box.max.y>height-4,box.max.y)
  const window=homeWindows.loungeWindow
  const [u,v]=passage('',...window.wall,window.x,window.width).local(x,y)
  assert.ok(Math.abs(u)<window.width/2&&-v>radius+23)
  assert.ok(height<window.low)
  for(const [a,b] of [window.at,[window.control.x,window.control.y]])
    assert.ok(Math.hypot(x-a,(y-b)/depth)>radius+42)
})

test('主角和父母经南窗双向跨过矮盆，双足离开后落地，偏离路线和庭院无误触',()=>{
  for(const id of ['zhou','mom','dad'])for(const sign of [1,-1]){
    const world=newHousehold(0),run=estate(world)
    initLife(run,world)
    const actor=world.people[id],p=actor.person
    for(const q of world.all)q.absent=q!==p
    p.daily=true
    const start=[x-sign*145,y],goal=[x+sign*145,y]
    assert.ok(level.clear(start,goal))
    moveZone(actor,'hall',start,sign>0?0:Math.PI)
    assert.equal(clearBoot(p,{x:x-55,y:y+20},{x:x+55,y:y+20}),0)
    actor.go(goal)
    let peak=0,samples=0
    for(let i=0;i<270;i++){
      actor.tick(1/60)
      const g=p.gait
      peak=Math.max(peak,g.stepRise)
      for(const leg of g.legs)if(Math.hypot(leg.x-x,(leg.y-y)/depth)<radius+3){
        samples++
        assert.ok(leg.lift*g.scale>height,[id,sign,i,leg.lift*g.scale].join(' '))
      }
    }
    assert.ok(peak>.9&&samples>0)
    assert.deepEqual([p.x,p.y],goal)
    assert.equal(p.gait.stepRise,0)
    assert.ok(p.gait.legs.every(leg=>leg.lift===0))
    p.zone='yard'
    assert.equal(clearBoot(p,{x:x-55,y},{x:x+55,y}),0)
  }
})
