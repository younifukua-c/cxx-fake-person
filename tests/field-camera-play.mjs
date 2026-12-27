// The caller starts a separate local server with its own PINEVEIL_MEDIA.
// Use the real first-person campaign and card APIs, leaving player saves alone.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium} from 'playwright-core'
import {playURL,outputFor} from './play-session.mjs'

const url=new URL(process.env.CAMERA_URL||playURL)
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)&&url.port&&url.port!=='2050',
  '请将 CAMERA_URL 指向使用独立 PINEVEIL_MEDIA 的本机测试端口，避开 2050')
url.searchParams.set('new','1')
url.searchParams.set('campaign','0')
url.searchParams.set('view','eyes')
const out=resolve(outputFor('field-camera-play'))
if(process.platform==='win32')assert.match(out,/^E:[\\/]/i)
await mkdir(out,{recursive:true})
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const software=process.env.SOFTWARE==='1'||process.argv.includes('--software')
const args=['--disk-cache-dir='+resolve(out,'chrome'),'--disable-breakpad']
if(software)args.push('--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu')
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome',args})
const report={url:url.href,software,errors:[],shots:[]}

// Read pixels from the same stage that is recorded, never the LED / LCD
// overlay. Sampling a central patch also avoids sightline vignetting.
async function luminance(source){
  const canvas=document.createElement('canvas')
  canvas.width=64;canvas.height=36
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(source,0,0,64,36)
  const rgba=ctx.getImageData(20,10,24,16).data
  let sum=0
  for(let i=0;i<rgba.length;i+=4)sum+=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]
  return sum*4/rgba.length
}

try{
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,serviceWorkers:'block'})
  const timeout=software?240000:90000
  page.setDefaultTimeout(timeout)
  page.on('pageerror',e=>{report.errors.push(e.message);console.error(e.stack)})
  page.on('crash',()=>console.error('Game renderer stopped'))
  page.on('console',m=>{
    if(m.type()==='error')console.error(m.text().slice(0,500))
  })
  page.on('response',r=>{if(r.status()>=400)report.errors.push([r.status(),r.url()])})
  const camera=page.locator('#fieldCamera.modeled')
  const stage=page.locator('#stage[data-world=estate]')
  const button=action=>camera.locator('[data-cam='+action+']')
  const click=action=>button(action).click()
  const frames=()=>page.evaluate(()=>new Promise(resolve=>{
    requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  }))
  const snap=async name=>{
    await page.screenshot({path:resolve(out,name+'.png')})
    report.shots.push(name)
    console.log(name)
  }
  const card=()=>page.evaluate(()=>fetch('/camera').then(r=>r.json()))
  const size=()=>stage.evaluate(c=>[c.width,c.height])
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await camera.waitFor({state:'attached'})
  console.log('camera ready')
  await page.locator('body[data-eyes=true][data-view=room] #fieldCamera.modeled:not([data-busy])').waitFor()
  await page.locator('#opening').waitFor({state:'hidden'})
  await stage.waitFor()
  report.stage=await size()
  await snap('01-room')
  // Aim slightly down at the nearby floor, away from the sky and distant
  // yard. Using the physical mouse here exercises the default eye controller.
  const box=await stage.boundingBox()
  for(const y of [.27,.62])await page.mouse.move(box.x+box.width/2,box.y+y*box.height)
  await click('open')
  await page.locator('#fieldCamera.open .camBack:visible .camClock:not(:empty)').waitFor()
  await frames()
  report.clock=await camera.locator('.camClock').innerText()
  report.off=await stage.evaluate(luminance)
  await snap('02-camera')
  const toggle=async lit=>{
    await click('light')
    await camera.locator('[data-cam=light][aria-pressed="'+lit+'"]').waitFor()
    await frames()
    return stage.evaluate(luminance)
  }
  report.on=await toggle(true)
  await snap('03-light')
  const before=(await card()).length
  await click('photo')
  await camera.locator('[data-cam=photo]:enabled').waitFor()
  const saved=await card()
  assert.equal(saved.length,before+1,'没有新增照片')
  const photo=report.photo=saved[0]
  assert.equal(photo.ext,'jpg')
  assert.equal(photo.view,'room')
  assert.equal(photo.light,true)
  assert.deepEqual([photo.width,photo.height],report.stage)

  await click('video')
  await page.locator('#fieldCamera.recording').waitFor()
  await frames()
  await page.waitForTimeout(850)
  report.restored=await toggle(false)
  await snap('04-recording')
  await page.waitForTimeout(950)
  await click('close')
  await button('stop').waitFor()
  await snap('05-meter')
  await click('stop')
  await page.locator('#fieldCamera.recording').waitFor({state:'hidden'})
  const captures=await card()
  assert.equal(captures.length,before+2,'没有新增影片')
  const movie=report.movie=captures[0]
  assert.equal(movie.ext,'webm')
  assert.ok(movie.duration>=1600)
  assert.deepEqual([movie.width,movie.height],report.stage)

  await click('open')
  await click('roll')
  const video=page.locator('#cameraRoll video')
  await video.waitFor()
  report.playback=await video.evaluate(async v=>{
    const canvas=document.createElement('canvas')
    canvas.width=48;canvas.height=27
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const result={frames:0,span:0,changed:false}
    let first,reference
    v.muted=true
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('未能解码多帧录像')),45000)
      const done=()=>{clearTimeout(timer);resolve()}
      const sample=(_,frame)=>{
        first??=frame.mediaTime
        result.frames++
        result.span=frame.mediaTime-first
        ctx.drawImage(v,0,0,48,27)
        const pixels=ctx.getImageData(0,0,48,27).data
        reference??=pixels
        if(pixels.some((value,i)=>Math.abs(value-reference[i])>6))result.changed=true
        if(result.changed&&result.span>.45)return done()
        v.requestVideoFrameCallback(sample)
      }
      v.onended=done
      v.requestVideoFrameCallback(sample)
      v.play().catch(reject)
    })
    v.pause()
    return {...result,width:v.videoWidth,height:v.videoHeight,src:v.currentSrc}
  })
  await snap('06-movie')
  const replay=report.playback
  assert.ok(replay.src.endsWith('/camera/'+movie.id))
  // The browser's WebM encoder can crop an odd last row to a chroma pair.
  assert.ok(Math.abs(replay.width-movie.width)<=1&&Math.abs(replay.height-movie.height)<=1)
  assert.ok(replay.frames>=2&&replay.changed&&replay.span>.3,JSON.stringify(replay))
  await page.locator('#cameraRoll [value=next]').click()
  const image=page.locator('#cameraRoll img')
  const decoded=await image.evaluate(async i=>{await i.decode();return [i.naturalWidth,i.naturalHeight,i.currentSrc]})
  assert.deepEqual(decoded.slice(0,2),report.stage)
  assert.ok(decoded[2].endsWith('/camera/'+photo.id))
  report.photoLuma=await image.evaluate(luminance)
  await snap('07-photo')
  await page.locator('#cameraRoll [value=back]').click()
  await click('close')
  await button('open').waitFor()
  await frames()
  await snap('08-return')
  assert.deepEqual(report.errors,[])
  assert.ok(report.on>Math.max(report.off,report.restored)+1,'补光未显著改变画布中心亮度')
  assert.ok(report.photoLuma>report.off+1,'照片里未记录补光')
  report.passed=true
  console.log(JSON.stringify(report))
}catch(error){
  report.failure=error.message
  throw error
}finally{
  await writeFile(resolve(out,'field-camera-play.json'),JSON.stringify(report,null,2))
  await browser.close()
}
