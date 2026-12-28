import test from 'node:test'
import assert from 'node:assert/strict'
import {cameraFinder} from '../src/render/camera-finder.js'
import {vapor} from '../src/render/kitchen-heat.js'
import {estateLayers,finishOverlay,presentEstate,presentSight,releaseEstate} from '../src/render/estate-present.js'

function rig(Frame){
  const frames=[],calls=[]
  const surface={classList:{add(){}},setAttribute(){},remove(){},style:{}}
  const scene={...surface,width:7680,height:4320},veil={...surface,width:190,height:108}
  const stage={...scene,id:'stage',isConnected:true,before(){},after(){},getContext:()=>ctx,dataset:{}}
  const ctx={canvas:stage,save(){},restore(){},resetTransform(){},
    getContextAttributes:()=>({alpha:true}),
    getTransform:()=>({a:4,d:3,e:-768,f:-216}),
    clearRect(){calls.push(['clear'])},
    drawImage(...args){calls.push([ctx.globalCompositeOperation,...args])}}
  const lcd={canvas:{width:800,height:450},drawImage(...args){calls.push(['lcd',...args])}}
  class Shot{
    constructor(source){
      assert.equal(source,scene)
      this.displayWidth=source.width
      this.displayHeight=source.height
      frames.push(this)
    }
    close(){assert.ok(!this.closed);this.closed=true}
  }
  const camera=cameraFinder(stage,Frame===undefined?Shot:Frame)
  const draw=(bare=false,flat=false)=>{
    presentEstate(ctx,scene,true,flat)
    if(bare)finishOverlay(stage)
    presentSight(ctx,veil,2304,1728)
    camera.hold()
  }
  camera.sync(true,false)
  return {draw,camera,lcd,scene,stage,veil,frames,calls,ctx}
}

test('steam independent of held objects contributes to the LCD and clears across the doorstep',()=>{
  const {stage,ctx,draw,camera,lcd,calls}=rig()
  ctx.getTransform=()=>({a:4,d:4,b:0,c:0,e:0,f:0})
  Object.assign(ctx,{translate(){},scale(){},globalAlpha:1,fillRect(){},
    createRadialGradient:()=>({addColorStop(){}})})
  draw()
  vapor(ctx,450,300,0,1)
  finishOverlay(stage)
  camera.paint(lcd)
  assert.deepEqual(calls.find(x=>x[1]===stage).slice(2,6),[1576,804,448,512])
  assert.equal(estateLayers(stage).empty,false)
  calls.length=0
  draw(true)
  camera.paint(lcd)
  assert.equal(calls[0][0],'clear')
  assert.ok(!calls.some(x=>x[1]===stage))
  assert.equal(estateLayers(stage).empty,true)
})

test('finder follows the latest complete scene and projects the same veil at both sizes',()=>{
  const {camera,stage,veil,draw,lcd,frames,calls}=rig()
  draw(true)
  camera.paint(lcd)
  assert.deepEqual(calls.splice(0),[['clear'],['lcd',frames[0],0,0,800,450],['lcd',veil,-80,-22.5,960,540]])
  draw()
  assert.ok(frames[0].closed)
  assert.deepEqual(calls.splice(0),[['clear']])
  camera.paint(lcd)
  assert.deepEqual(calls.splice(0),[['lcd',frames[1],0,0,800,450],['lcd',stage,0,0,800,450],['lcd',veil,-80,-22.5,960,540]])
  draw() // the LCD skipped this refresh
  assert.ok(camera.expose())
  assert.deepEqual(calls,[['clear'],['destination-over',frames[2],0,0],['source-over',veil,-768,-216,9216,5184]])
  assert.equal(estateLayers(stage),undefined)
  assert.ok(frames.every(f=>f.closed))
  assert.ok(camera.expose())
  assert.equal(calls.length,3)
})

test('recording has one complete native stream until stop, even with the device folded',()=>{
  const {camera,stage,scene,draw,frames,calls}=rig()
  draw(true)
  assert.ok(camera.expose())
  assert.equal(calls[1][0],'copy')
  camera.sync(true,true)
  draw()
  camera.sync(false,true)
  draw()
  assert.equal(stage.dataset.capture,'camera')
  assert.equal(frames.length,1)
  assert.equal(calls.filter(c=>c[1]===scene).length,2)
  camera.sync(true,false)
  draw()
  assert.equal(frames.length,2)
  draw(false,true)
  assert.ok(frames[1].closed)
  assert.ok(camera.expose())
  stage.dataset.capture='export'
  camera.sync(true,true)
  camera.sync(false,false)
  assert.equal(stage.dataset.capture,'export')
})

test('never use stale colour after a scene switch, resize, suspension or close',()=>{
  const {camera,stage,draw,frames}=rig()
  draw()
  camera.release()
  assert.ok(!camera.expose())
  draw()
  stage.height=1080
  assert.ok(!camera.expose())
  stage.height=4320
  draw()
  camera.sync(false,false)
  assert.ok(!camera.expose())
  releaseEstate(stage)
  assert.ok(frames.every(f=>f.closed))
})

test('unsupported or cropped frames fall back before the live buffer expires',()=>{
  for(const Frame of [null,class{constructor(){throw Error('unavailable')}},class{close(){}}]){
    const {stage,camera,draw,scene,calls}=rig(Frame)
    draw()
    assert.equal(stage.dataset.capture,'camera')
    assert.equal(calls.filter(c=>c[1]===scene).length,1)
    assert.ok(!estateLayers(stage))
    assert.ok(camera.expose())
    camera.sync(false,false)
    assert.equal(stage.dataset.capture,undefined)
  }
})
