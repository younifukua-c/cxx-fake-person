// Probe authoring calls and labels only. No model export, assets or renderer.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'

const links={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js',
  '/three/loaders/GLTFLoader.js':'three/addons/loaders/GLTFLoader.js'}
const hooks=registerHooks({resolve:(id,ctx,next)=>next(links[id]??id,ctx)})
const {frontRails}=await import('../src/render/estate-byre.js')
const {yardParts}=await import('../tools/n01-yard-parts.mjs')
hooks.deregister()
const text=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')

test('分件只变归属，原棚栏所有杆件和闩的尺寸、色值、转角及顺序不变',()=>{
  const run=(...args)=>{
    const log=[]
    const collect=kind=>(parent,...values)=>log.push({parent,values:[kind,...values]})
    const pivot=frontRails({beam:collect('beam'),rod:collect('rod')},'frame',...args)
    return {log,pivot}
  }
  const old=run(),split=run('wicket','latch')
  assert.ok(old.log.every(o=>o.parent==='frame'))
  assert.deepEqual(old.log.map(o=>o.values),split.log.map(o=>o.values))
  const hardware=split.log.filter(o=>o.parent==='latch')
  assert.equal(hardware.length,1)
  assert.deepEqual(hardware[0].values.slice(3),[-14,80,151,29,6,5])
  assert.equal(split.log.filter(o=>o.parent==='wicket').length,7)
  const [x,,z]=split.pivot
  const pins=split.log.filter(({values:[key,,,p]})=>key==='rod'&&p[0]===x&&p[2]===z)
  assert.equal(pins.length,2)
  assert.ok(pins.every(p=>p.parent==='frame'))
})

test('同一队列只写候选材料，原棚不带动物，梯与粮箱保留谷仓来源',()=>{
  assert.equal(typeof yardParts,'function')
  const source=text('tools/n01-yard-parts.mjs')
  const entries=Array.from(source.matchAll(/\btake\('(\w+)'/g),m=>m[1])
  assert.deepEqual(entries,['Egg','Nest','Tap','Channel','Cistern','Frame','Wicket','Latch','FeedBin','Ladder'])
  assert.ok(source.indexOf('shells[0].count=1')<source.indexOf("take('Egg'"))
  assert.ok(source.includes("take('Tap',grip.parent,{gripCm:origin(grip)})"))
  assert.equal(source.split(",'Hayloft')").length-1,2)
  assert.doesNotMatch(source,/loadLivestock|new GLTFLoader|fetch\(|\blivestock\(/)
  const job=text('tools/native-pc.ps1')
  assert.ok(text('tools/native-queue.mjs').includes("'N01YardParts'"))
  assert.ok(job.includes('"$run/yard-parts.json" --yard-parts'))
  assert.ok(job.indexOf('.work/office.lock')<job.indexOf('--yard-parts'))
  assert.ok(job.indexOf('.work/remote-pending.json')<job.indexOf('--yard-parts'))
})
