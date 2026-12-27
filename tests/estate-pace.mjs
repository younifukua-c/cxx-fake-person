import {campaignReady} from './gate-input.mjs'
// Record the actual daily game canvas at normal simulation speed, without
// seeking or inserting poses. The test hook only reads the live camera and gait.
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/MaterialMotion/pace'
await mkdir(out,{recursive:true})
if(process.platform==='win32')Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/chrome']})
try{
  const p=await browser.newPage({viewport:{width:1600,height:900}})
  p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||45000))
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  p.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
  // Read the actual local bone rotations after shoe fitting, without
  // affecting the animation clock, stepping the rig or writing to a save.
  await p.route('**/src/render/cast.js*',async r=>{
    const res=await r.fetch(),src=await res.text()
    const hook='shoes.forEach((plant,i)=>plant(person.gait.legs[i].lift))'
    assert.ok(src.includes(hook))
    await r.fulfill({response:res,body:src.replace(hook,hook+`
      window.runBones??=new Map()
      window.runBones.set(person.id,limbs.map(({thigh,shin,arm,elbow})=>
        [-thigh.rotation.x,shin.rotation.x,arm.rotation.x,-elbow.rotation.x].map(a=>a*180/Math.PI)))`)})
  })
  await p.route('**/src/vigil.js*',async r=>{
    const res=await r.fetch()
    await r.fulfill({response:res,body:await res.text()+`
      window.playerStride=()=>{
        const {x,y,zone,walking,speed,running,heading,gait}=actor.person
        const feet=gait.legs.map(({forward,lift,tilt})=>({forward,lift,tilt}))
        const bones=window.runBones?.get(actor.person.id)
        return {x,y,zone,walking,speed,running,heading,feet,hip:gait.runHip,bones,
          phase:gait.moving?.phase??1,swing:gait.moving?.i??1-gait.next,hall:room.frame().hall}
      }`})
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await p.waitForSelector('canvas[data-world=estate]')
  await campaignReady(p)
  const click=async(x,y,run=false)=>{
    const {hall}=await p.evaluate(()=>playerStride())
    const b=await p.locator('#stage').boundingBox()
    const u=(hall.x+x*hall.scale)/W,v=(hall.y+y*hall.scale)/H
    assert.ok(u>.01&&u<.99&&v>.01&&v<.99,JSON.stringify({x,y,u,v}))
    await p.mouse.click(b.x+u*b.width,b.y+v*b.height,{clickCount:run?2:1})
  }
  await p.keyboard.press('Home')
  await p.waitForTimeout(460)
  await click(1870,925,true)
  await p.waitForFunction(()=>playerStride().zone==='yard'&&!playerStride().walking)
  await p.keyboard.press('r')
  await p.waitForTimeout(850)
  await p.evaluate(()=>{
    const stream=document.querySelector('#stage').captureStream(60)
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:18000000})
    const chunks=[],frames=[]
    const start=performance.now()
    recorder.ondataavailable=e=>chunks.push(e.data)
    function sample(t){
      if(recorder.state!=='recording')return
      const {hall,...m}=playerStride()
      frames.push({ms:t-start,scale:hall.scale,...m})
      requestAnimationFrame(sample)
    }
    window.finishStride=()=>new Promise(resolve=>{
      recorder.onstop=()=>{
        stream.getTracks().forEach(t=>t.stop())
        const reader=new FileReader()
        reader.onload=()=>resolve({frames,video:reader.result.split(',')[1]})
        reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}))
      }
      recorder.stop()
    })
    recorder.start()
    requestAnimationFrame(sample)
  })
  await p.waitForTimeout(400)
  const stop=async()=>{
    await p.waitForFunction(()=>!playerStride().walking)
    await p.waitForTimeout(580)
  }
  await click(1588,940)
  await p.waitForFunction(()=>playerStride().walking&&!playerStride().running)
  await stop()
  await click(1956,920,true)
  await p.waitForFunction(()=>playerStride().running&&playerStride().speed>240)
  await stop()
  await click(1570,915,true)
  await p.waitForFunction(()=>playerStride().running&&playerStride().x<735)
  await click(1870,995)
  await p.waitForFunction(()=>playerStride().walking&&!playerStride().running)
  await stop()
  const {video,frames}=await p.evaluate(()=>finishStride())
  await writeFile(out+'/walk-run.webm',Buffer.from(video,'base64'))
  await writeFile(out+'/walk-run.json',JSON.stringify(frames))
  assert.deepEqual(errors,[])
  assert.ok(frames.every(f=>f.zone==='yard'&&f.scale===frames[0].scale))
  assert.ok(frames.some(f=>!f.running&&f.speed>100)&&frames.some(f=>f.running&&f.speed>240))
  const running=frames.filter(f=>f.running&&f.speed>260&&f.bones)
  const peak=Math.max(...running.flatMap(f=>f.bones.map(b=>b[0])))
  console.log('fast running frames, peak forward thigh (deg)',running.length,peak)
  assert.ok(running.length>5&&peak<46,'大腿前摆或实机采样异常 '+peak)
  assert.ok(!frames.at(-1).walking)
  console.log('PASS single click, stop, run, reverse, redirect to walk, settle',frames.length,frames.at(-1).ms)
}finally{await browser.close()}
