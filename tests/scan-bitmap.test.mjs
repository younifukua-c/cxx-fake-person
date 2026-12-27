import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scanBitmap} from '../src/render/scan-bitmap.js'

function fixture(t){
  const previous=globalThis.Worker,bitmap=globalThis.createImageBitmap,jobs=[]
  globalThis.Worker=class {
    constructor(url){
      assert.ok(url.pathname.endsWith('/render/scan-worker.js'))
      jobs.push(this)
    }
    postMessage(message){this.input=message}
    terminate(){this.stopped=true}
  }
  t.after(()=>{
    if(previous)globalThis.Worker=previous
    else delete globalThis.Worker
    if(bitmap)globalThis.createImageBitmap=bitmap
    else delete globalThis.createImageBitmap
  })
  return jobs
}

test('近景纹理在后台保留指定的分辨率、色彩和翻转选项，传回后释放线程',async t=>{
  const jobs=fixture(t),input=new Blob(),image={width:8192}
  const options={imageOrientation:'flipY',colorSpaceConversion:'none',resizeWidth:8192}
  const task=scanBitmap(input,options,new AbortController().signal)
  assert.deepEqual(jobs[0].input,{blob:input,options})
  jobs[0].onmessage({data:{image}})
  assert.equal(await task,image)
  assert.ok(jobs[0].stopped)
})

test('换焦销毁旧线程，取消的请求不会回退到主线程再解码',async t=>{
  const jobs=fixture(t),controller=new AbortController()
  globalThis.createImageBitmap=()=>assert.fail('stale scan')
  const task=scanBitmap(new Blob(),{},controller.signal)
  controller.abort()
  await assert.rejects(task,{name:'AbortError'})
  await assert.rejects(scanBitmap(new Blob(),{},controller.signal),{name:'AbortError'})
  assert.equal(jobs.length,1)
  assert.ok(jobs[0].stopped)
})

test('不支持独立线程时仍按原尺寸解码，不因坏图重试整张',async t=>{
  const jobs=fixture(t),controller=new AbortController()
  const input=new Blob(),options={resizeWidth:4096}
  let count=0
  globalThis.createImageBitmap=(blob,opts)=>{count++;return [blob,opts]}
  const task=scanBitmap(input,options,controller.signal)
  jobs[0].onerror({preventDefault(){}})
  assert.deepEqual(await task,[input,options])
  const broken=scanBitmap(input,options,controller.signal)
  jobs[1].onmessage({data:{error:'bad image'}})
  await assert.rejects(broken,/bad image/)
  assert.equal(count,1)
  assert.ok(jobs.every(j=>j.stopped))
})
