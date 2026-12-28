import test from 'node:test'
import assert from 'node:assert/strict'
import {cameraBuffer} from '../src/render/camera-buffer.js'
import {cameraFinder} from '../src/render/camera-finder.js'
import {finishOverlay,inkBounds,presentEstate,presentSight,releaseEstate,retainBeam} from '../src/render/estate-present.js'

// A tiny asymmetric colour target makes orientation errors unambiguous.
function fixture(){
  const live=new Set(),resolves=[],sizes=[]
  const reserve=()=>{const handle={};live.add(handle);return handle}
  const release=h=>assert.ok(live.delete(h))
  const gl={
    drawingBufferWidth:4,drawingBufferHeight:2,drawingBufferColorSpace:'srgb',
    FRAMEBUFFER:'both',READ_FRAMEBUFFER:'read',DRAW_FRAMEBUFFER:'write',
    RENDERBUFFER_BINDING:'existing',FRAMEBUFFER_COMPLETE:'ok',COLOR_BUFFER_BIT:'colour',
    RGBA8:'rgba8',NEAREST:'nearest',LINEAR:'linear',SCISSOR_TEST:'clip',
    READ_FRAMEBUFFER_BINDING:'read',DRAW_FRAMEBUFFER_BINDING:'write',
    renderbufferStorage(type,format,w,h){sizes.push([format,w,h])},
    createFramebuffer:reserve,createRenderbuffer:reserve,deleteFramebuffer:release,deleteRenderbuffer:release,
    bindRenderbuffer(t,handle){gl.existing=handle},
    bindFramebuffer(t,handle){if(t!=='write')gl.read=handle;if(t!=='read')gl.write=handle},
    isFramebuffer:h=>live.has(h),framebufferRenderbuffer(){},checkFramebufferStatus:()=>gl.complete,
    complete:'ok',isContextLost:()=>gl.lost,isEnabled:k=>gl[k],getParameter:k=>gl[k],
    getContextAttributes:()=>({alpha:true}),existing:{},
    blitFramebuffer(...args){resolves.push(args)},
    readPixels(x,y,w,h,format,type,bytes){
      assert.equal(bytes.length,w*h*4)
      assert.ok(live.has(gl.read))
      assert.ok(!gl.write)
      for(let i=0;i<h;i++)bytes.fill(i+1,i*w*4,(i+1)*w*4)
    }
  }
  const ctx={canvas:{width:2,height:1},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(image){this.last=image.data}}
  const scene={width:4,height:2,getContext:()=>gl}
  return {gl,ctx,scene,live,resolves,sizes}
}
test('only the LCD scales, its colour buffer is reused, exposure flips full native rows and restores bindings',()=>{
  const {gl,ctx,scene,live,resolves,sizes}=fixture()
  const initial=gl.existing
  const buffer=cameraBuffer(scene)
  for(let i=0;i<3;i++){
    assert.ok(buffer.retain())
    buffer.preview(ctx)
    assert.equal(gl.existing,initial)
    assert.equal(gl.read,null)
    assert.equal(gl.write,null)
    assert.equal(ctx.last.length,8)
  }
  assert.deepEqual(sizes,[['rgba8',4,2],['rgba8',2,1]])
  assert.deepEqual(resolves.slice(0,2),[
    [0,0,4,2,0,0,4,2,'colour','nearest'],[0,0,4,2,0,1,2,0,'colour','linear']])
  ctx.canvas.width=3
  buffer.preview(ctx)
  assert.equal(live.size,4)
  assert.ok(buffer.expose(ctx,true))
  assert.deepEqual([...ctx.last],[...Array(16).fill(2),...Array(16).fill(1)])
  gl.lost=true
  assert.equal(buffer.expose(ctx,true),false)
  buffer.close()
  assert.equal(live.size,0)
})

test('decline a busy or incompatible renderer, release incomplete allocations and never overwrite its target',()=>{
  for(const flags of [{read:{}},{write:{}},{clip:true},{drawingBufferColorSpace:'display-p3'},{drawingBufferHeight:1}]){
    const {gl,scene,live}=fixture()
    Object.assign(gl,flags)
    assert.equal(cameraBuffer(scene),undefined)
    assert.equal(live.size,0)
  }
  const {gl,scene,live}=fixture()
  gl.complete='incomplete'
  assert.throws(()=>cameraBuffer(scene),/incomplete/)
  assert.equal(live.size,0)
  assert.equal(gl.write,null)
})

function movie(){
  const {gl,ctx:lcd,scene,live,resolves}=fixture()
  scene.width=gl.drawingBufferWidth=7680
  scene.height=gl.drawingBufferHeight=4320
  const stream=[],screen=[],veil={}
  const stage={id:'stage',width:7680,height:4320,isConnected:true,dataset:{},getContext:()=>ctx}
  const ctx={canvas:stage,getContextAttributes:()=>({alpha:true}),save(){},restore(){},resetTransform(){},
    getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0}),drawImage(...args){stream.push(args)}}
  lcd.drawImage=(...args)=>screen.push(args)
  const camera=cameraFinder(stage,null)
  camera.sync(true,true)
  function draw(mode){
    presentEstate(ctx,scene,true,mode==='survey',mode==='lamp')
    if(mode==='clock'||mode==='lamp')inkBounds(ctx,96,64,16,16)
    if(mode!=='unbounded')finishOverlay(stage)
    if(!presentSight(ctx,veil,7680,4320))ctx.drawImage(veil,0,0,7680,4320)
    if(mode==='lamp')retainBeam(stage,c=>{assert.equal(c,lcd);screen.push(['screen beam'])})
    assert.deepEqual(stream.splice(0),[[scene,0,0],[veil,0,0,7680,4320]])
    camera.hold()
    assert.ok(camera.expose())
    assert.equal(stream.length,0,'photo reuses the composed recording frame')
  }
  return {camera,draw,gl,lcd,live,resolves,screen,stage,veil}
}
test('the recording always gets the full scene, only the open LCD reads the small buffer and final ink crop',()=>{
  const {camera,draw,lcd,live,resolves,screen,stage,veil}=movie()
  draw()
  draw('clock') // skip an LCD refresh, not a recorder frame
  camera.paint(lcd)
  assert.equal(lcd.last.length,8)
  assert.deepEqual(resolves.map(args=>args.slice(0,8)),[
    [0,0,7680,4320,0,0,7680,4320],[0,0,7680,4320,0,0,7680,4320],[0,0,7680,4320,0,1,2,0]])
  const x=2/7680,y=1/4320
  assert.deepEqual(screen.splice(0),[[veil,0,0,2,1],[stage,64,32,64,64,x*64,y*32,x*64,y*64]])
  draw()
  camera.paint(lcd)
  assert.deepEqual(screen.splice(0),[[veil,0,0,2,1]])
  for(const mode of ['survey','unbounded']){
    draw(mode)
    camera.paint(lcd)
    assert.deepEqual(screen.splice(0),[[stage,0,0,2,1]])
    assert.equal(live.size,0)
  }
  draw()
  camera.sync(false,true)
  const n=resolves.length
  draw()
  assert.equal(live.size,0)
  assert.equal(resolves.length,n)
  assert.equal(stage.dataset.capture,'camera')
})
test('full stage gets the lamp, preview adds the beam once before restoring already lit clock pixels',()=>{
  const {camera,draw,lcd,screen,stage,veil}=movie()
  for(const recording of [false,true]){
    camera.sync(true,recording)
    draw('lamp')
    camera.paint(lcd)
    const x=2/7680,y=1/4320
    assert.deepEqual(screen.splice(0),[[veil,0,0,2,1],['screen beam'],[stage,64,32,64,64,x*64,y*32,x*64,y*64]])
  }
  draw()
  camera.paint(lcd)
  assert.deepEqual(screen.splice(0),[[veil,0,0,2,1]])
})
test('switching away and losing the preview buffer never obscures a recording or resurrects older ink',()=>{
  const {camera,draw,gl,lcd,live,screen,stage}=movie()
  draw()
  releaseEstate(stage)
  camera.hold()
  camera.paint(lcd)
  assert.deepEqual(screen.splice(0),[[stage,0,0,2,1]])
  assert.equal(live.size,0)
  draw('clock')
  gl.readPixels=()=>{throw Error('preview unavailable')}
  camera.paint(lcd)
  assert.deepEqual(screen.splice(0),[[stage,0,0,2,1]])
  assert.equal(live.size,0)
  assert.equal(gl.read,null)
  draw()
  assert.equal(live.size,0)
  assert.equal(stage.dataset.capture,'camera')
  camera.sync(false,false)
  assert.ok(!stage.dataset.capture)
})
