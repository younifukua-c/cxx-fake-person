import {campaignReady,walkToGate} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'

// Run an isolated server with its own card. Never add test media to a player's album.
const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/FieldCam'
const card=resolve(out,'card-'+randomUUID())
const port=Number(process.env.CAMERA_TEST_PORT||2057)
await mkdir(out,{recursive:true})
const server=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,PORT:String(port),PINEVEIL_MEDIA:card}})
const ready=await Promise.race([once(server.stdout,'data'),once(server,'exit')])
assert.match(String(ready[0]).trim(),new RegExp('127.0.0.1:'+port+'/$'))
const base='http://127.0.0.1:'+port
let b,p
try{
  b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
  p=await b.newPage({viewport:{width:1440,height:810}})
  p.setDefaultTimeout(40000)
  const errors=[]
  p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
  p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
  const click=k=>p.locator('[data-cam='+k+']').click()
  const act=k=>p.locator('[data-do="'+k+'"]:visible').first().click()
  const key=k=>p.keyboard.press(k)
  const snap=async n=>{await p.waitForTimeout(480);await p.screenshot({path:out+'/cam-'+n+'.jpg',quality:96})}
  const list=()=>p.evaluate(()=>fetch('/camera').then(r=>r.json()))
  const live=()=>p.locator('body[data-orbit=true] #stage[data-sculpt]').waitFor()
  const enter=async query=>{
    await p.goto(base+'/?'+query)
    await p.locator('#fieldCamera.modeled').waitFor()
  }
  const photo=async()=>{
    const count=(await list()).length
    await click('photo')
    await p.locator('[data-cam=photo]:enabled').waitFor()
    const items=await list()
    assert.equal(items.length,count+1)
    const [latest]=items
    assert.equal(latest.ext,'jpg')
    const size=await p.locator('#stage').evaluate(c=>[c.width,c.height])
    assert.deepEqual([latest.width,latest.height],size)
    return latest
  }
  const inspectMovie=async()=>{
    const result=await p.locator('#cameraRoll video').evaluate(async v=>{
      v.muted=true
      const c=document.createElement('canvas'),ctx=c.getContext('2d')
      await v.play()
      const samples=[]
      for(let i=0;i<2;i++){
        await new Promise(r=>setTimeout(r,520))
        ctx.drawImage(v,0,0,300,150)
        samples.push(c.toDataURL())
      }
      return [v.currentTime,v.videoWidth,v.videoHeight,samples[0]!==samples[1]]
    })
    assert.ok(result[0]>.3&&result[1]>=1600&&result[2]>=900&&result[3],String(result))
  }
  await enter('campaign=0&new=1')
  await campaignReady(p)
  await snap('pocket')
  await click('open')
  await snap('active')
  assert.equal(await p.locator('.camClock').innerText(),'09:00')
  const hall=await photo()
  assert.equal(hall.view,'room')
  assert.equal(hall.light,false)
  await click('light')
  const bright=await photo()
  assert.ok(bright.light)
  // Look around the actual camera model. Releasing restores the viewfinder.
  const lcd=await p.locator('.camScreen').boundingBox()
  await p.mouse.move(lcd.x+lcd.width*.55,lcd.y+lcd.height*.5)
  await p.mouse.down()
  await p.mouse.move(lcd.x-78,lcd.y+95,{steps:8})
  await snap('lens')
  await p.mouse.up()
  await key('h')
  await p.waitForTimeout(320)
  await key('x')
  await p.waitForSelector('#fieldCamera.recording')
  await click('close')
  await p.locator('.camMeter').waitFor()
  await snap('minimized')
  await p.waitForTimeout(600)
  await walkToGate(p)
  await p.locator('#verbs:visible').waitFor()
  await key('e');await live()
  await key('g');await snap('ranger')
  const guest=await photo()
  assert.equal(guest.view,'close')
  await p.waitForTimeout(740)
  await click('light')
  await p.waitForTimeout(550)
  await p.mouse.move(710,266)
  for(let i=0;i<6;i++){
    await p.mouse.wheel(0,-68)
    await p.waitForTimeout(125)
  }
  await p.waitForTimeout(640)
  await snap('detail')
  const lit=await photo()
  assert.ok(lit.light&&lit.view==='close')
  await p.mouse.move(606,298)
  await p.mouse.down()
  for(let i=1;i<=29;i++){
    await p.mouse.move(606+8*i,298+i)
    await p.waitForTimeout(55)
  }
  await p.mouse.up()
  await snap('turn')
  await p.waitForTimeout(1350)
  await key('g')
  await key('x')
  await p.waitForSelector('#fieldCamera.recording',{state:'hidden'})
  await key('g')
  await click('roll')
  const [movie]=await list()
  assert.equal(movie.ext,'webm')
  assert.ok(movie.duration>2000)
  await inspectMovie()
  await snap('replay')
  await p.locator('#cameraRoll [value=next]').click()
  await p.locator('#cameraRoll img').evaluate(i=>i.decode())
  await snap('photo')
  const download=p.waitForEvent('download')
  await p.locator('#cameraRoll a').click()
  assert.ok((await download).suggestedFilename().endsWith('.jpg'))
  await key('Escape');await live()
  await key('Escape');await p.waitForSelector('body[data-view=room]')
  await enter('seed=0')
  await act('sign')
  await p.waitForSelector('body[data-gesture=write]')
  await key('Escape');await act('decide');await act('admit')
  await key('q');await live()
  await click('open');await snap('patrol')
  const visit=await photo()
  assert.equal(visit.view,'patrol')
  await click('video')
  await p.waitForTimeout(1100)
  await key('Space')
  await p.locator('#fieldCamera').waitFor({state:'hidden'})
  await p.waitForTimeout(1400)
  await key('Escape')
  await p.locator('#fieldCamera').waitFor()
  await p.waitForTimeout(1200)
  await click('video')
  await click('roll')
  assert.equal((await list())[0].view,'patrol')
  await inspectMovie()
  await key('Escape')
  await p.setViewportSize({width:820,height:461})
  await enter('campaign=0&lang=en-US&new=1')
  await click('open');await snap('compact')
  assert.equal(await p.locator('[data-cam=video] span').innerText(),'Film')
  assert.equal(await p.locator('#sounds [data-cue=bell],#sounds [data-sound=bell]').count(),0)
  assert.ok(await p.locator('#fieldCamera [data-cam=roll]').evaluate(el=>{
    const r=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }))
  await click('roll')
  const before=await list()
  assert.equal(before.length,7)
  await p.locator('#cameraRoll [value=delete]').click()
  assert.equal((await list()).length,7)
  await p.locator('#cameraRoll [value=delete]').click()
  await p.waitForFunction(()=>document.querySelector('#cameraRoll b').textContent==='1 / 6')
  assert.equal((await list()).length,6)
  await key('Escape')
  await click('video')
  await p.waitForTimeout(1350)
  await key('Escape')
  await p.locator('[data-cmd=home]:visible').click()
  await p.waitForSelector('body[data-view=title]')
  const saved=await list()
  assert.equal(saved.length,7)
  assert.ok(saved[0].ext==='webm'&&saved[0].duration>=1000)
  assert.deepEqual(errors,[])
  console.log('PASS live camera, E card, lamp, JPEG, cross-view movie, playback, export, patrol, reload, English controls, confirm delete',card)
}catch(e){
  if(p)await p.screenshot({path:out+'/cam-fail.jpg'})
  throw e
}finally{await b?.close();server.kill()}
