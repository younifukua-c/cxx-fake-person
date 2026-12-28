import test from 'node:test'
import assert from 'node:assert/strict'
import {cameraBuffer} from '../src/render/camera-buffer.js'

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
