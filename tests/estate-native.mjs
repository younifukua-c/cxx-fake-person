import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'
import {minEstateScale} from '../src/render/manor-camera.js'
import {survey} from './ground-input.mjs'

const temperature=async()=>Number((await promisify(execFile)('nvidia-smi',
  ['--query-gpu=temperature.gpu','--format=csv,noheader,nounits'],{windowsHide:true})).stdout.trim())
const average=values=>{
  const sorted=values.slice().sort((a,b)=>a-b)
  return {samples:values.length,fps:1000*values.length/values.reduce((a,b)=>a+b),
    p95:sorted[Math.ceil(values.length*.95)-1],max:sorted.at(-1)}
}

// This code runs only inside the isolated test tab. Never skip a frame
// while measuring. After the last requested render freeze the page so PNG
// compression doesn't turn into a prolonged high-resolution stress test.
export const nativeHook=`
  if(window.takeNative&&c.canvas.width===7680){
    const sample=window.nativeDraw
    if(sample){
      const now=performance.now()
      if(farm.player().running)sample.moving=(sample.moving??0)+1
      if(sample.previous)sample.values.push(now-sample.previous)
      sample.previous=now
    }
    if(!sample||sample.values.length>=sample.count){
      window.capturedNative=true
    }
  }`

export async function original(p,out,report,name,count=0){
  const sweep=process.argv.includes('--sweep')
  const software=(sweep||process.argv.includes('--field-study'))&&process.argv.includes('--software')
  let start=software?null:await temperature()
  if(!software&&(process.argv.includes('--field-study')||sweep||process.argv.includes('--eyes'))){
    await p.evaluate(()=>window.cooling=true)
    for(let i=0;i<48&&start>73;i++){
      await p.waitForTimeout(2500)
      start=await temperature()
    }
  }
  if(process.argv.includes('--leaf-skin')&&start>=77){
    await p.evaluate(()=>window.cooling=true)
    for(let i=0;i<20&&start>=77;i++){
      await p.waitForTimeout(3000)
      start=await temperature()
    }
  }
  if(!software)assert.ok(start>0&&start<78,'GPU temperature '+start)
  await p.evaluate(n=>{
    window.cooling=false
    document.querySelector('#stage').dataset.capture='export'
    window.nativeDraw=n?{count:n,values:[]}:null
    window.takeNative=window.readFarm=true
  },count)
  // The game's ResizeObserver selects the native canvas. Read its unchanged
  // pixels before DOM composition and independently check the GL viewport.
  await p.setViewportSize({width:7690,height:4340})
  const deadline=Date.now()+(software?160000:sweep?40000:16000)
  let peak=start
  while(!await p.evaluate(()=>!!window.capturedNative)){
    if(Date.now()>deadline)throw Error('No native frame')
    if(!software){
      peak=Math.max(peak,await temperature())
      assert.ok(peak<82,'GPU temperature '+peak)
    }
    await p.waitForTimeout(300)
  }
  const data=report.frames[name]=await p.evaluate(()=>window.farmView)
  if(software)assert.match(data.adapter,/SwiftShader/i)
  if(process.argv.includes('--field-study')){
    data.orchard=await p.evaluate(()=>window.orchardDraw)
    const {sheet,width,weight,colour,normal,wet,close}=data.orchard
    assert.deepEqual([sheet,width,weight],[1,7680,0])
    assert.deepEqual(colour,[8192,8192])
    assert.deepEqual(normal,[8192,8192])
    assert.ok(wet>.5&&close>0,'Wet near-field shading must be active on the actual draw')
  }
  assert.deepEqual(data.canvas,[7680,4320])
  assert.deepEqual(data.size,data.canvas)
  assert.deepEqual(data.viewport,[0,0,...data.size])
  assert.equal(data.camera,process.argv.includes('--eyes')?'PerspectiveCamera':'OrthographicCamera')
  if(count){
    const {values,moving}=await p.evaluate(()=>window.nativeDraw)
    assert.equal(values.length,count)
    data.intervals=average(values)
    data.runningFrames=moving
    data.resize=average(values.slice(0,8))
    data.steady=average(values.slice(8))
    data.frameTimes=values
  }
  const png=await p.evaluate(()=>document.querySelector('#stage').toDataURL('image/png'))
  const bytes=Buffer.from(png.split(',')[1],'base64')
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],data.size)
  data.sha256=createHash('sha256').update(bytes).digest('hex')
  await writeFile(out+'/'+name+'.png',bytes)
  if(process.argv.includes('--field-study')){
    await p.screenshot({path:out+'/'+name+'-detail.png',clip:{x:2770,y:1310,width:1390,height:860}})
  }
  if(!software)data.maxObservedC=Math.max(peak,await temperature())
  console.log(name,data.size,data.maxObservedC,data.intervals??'',data.steady??'',data.runningFrames??'')
  await p.setViewportSize({width:W,height:H})
  await p.waitForFunction(()=>document.querySelector('#stage').width<7680,null,{timeout:software?30000:3000})
  await p.evaluate(()=>{
    window.takeNative=window.capturedNative=false
    delete document.querySelector('#stage').dataset.capture
    window.readFarm=true
  })
  await p.waitForFunction(()=>!window.readFarm)
}

export async function nativeAlbum(p,out,report){
  await p.evaluate(()=>farm.day())
  for(const [name,x,y] of [['garden',135,670],['byre',3890,-52],['woods',-1488,21],['ridge',12650,81]]){
    await p.evaluate(([x,y,k,w,h])=>{
      const {room}=farm
      room.homestead()
      const f=room.frame().yard
      room.pan(w/2-f.x-x*k,h/2-f.y-y*k)
    },[x,y,minEstateScale,W,H])
    await p.waitForTimeout(1200)
    await original(p,out,report,name)
  }
}

export async function followRun(p,out,report){
  // Keep automatic following, use an ordinary mouse double-click through
  // the existing approach and actually traverse the threshold and track.
  const xy=await survey(p,'yard',[2650,200])
  assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,xy),'stage')
  await p.mouse.dblclick(...xy,{delay:30})
  await p.waitForFunction(()=>farm.player().zone==='yard'&&farm.player().walking,null,{timeout:30000})
  report.running=await p.evaluate(async()=>{
    const records=[]
    for(let i=0;i<210;i++){
      await new Promise(requestAnimationFrame)
      const {x,y,running,speed}=farm.player()
      records.push({time:performance.now(),x,y,running:!!running,speed})
    }
    return records
  })
  const rows=report.running
  report.sprint={...average(rows.slice(1).map((r,i)=>r.time-rows[i].time)),running:rows.filter(r=>r.running).length}
  console.log('following',report.sprint,rows[0],rows.at(-1))
  assert.ok(report.sprint.running>100)
  assert.ok(Math.hypot(rows[0].x-rows.at(-1).x,rows[0].y-rows.at(-1).y)>260)
  await original(p,out,report,'track-8k',72)
}
