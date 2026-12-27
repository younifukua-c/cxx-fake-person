import {campaignReady,walkToGate} from '../tests/gate-input.mjs'
// Only launch a newly built executable with its own hidden window, profile,
// album and ephemeral test endpoint. No access to existing browser sessions.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdir,readFile,readdir} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium} from 'playwright-core'
import {checksum} from './build.mjs'

const path=resolve(process.argv[2]||'')
assert.match(path,/^E:\\Pineveil\\Builds\\Pineveil-\d{17}$/i)
const app=join(path,'resources/app')
const hashes=JSON.parse(await readFile(join(path,'checksums.json'),'utf8'))
for(const [file,hash] of Object.entries(hashes))assert.equal(await checksum(join(app,file)),hash,file)
const id=randomUUID()
const out=join('E:/temp/Pineveil/Win64','check-'+id)
await mkdir(out,{recursive:true})
console.log('Checking',path,'in',out)

async function play(check){
  const env={...process.env,PINEVEIL_TEST_ID:id,TEMP:out,TMP:out,TMPDIR:out}
  env.PINEVEIL_OFFSCREEN_TEST=process.argv.includes('--offscreen')?'1':'0'
  delete env.ELECTRON_RUN_AS_NODE
  delete env.NODE_OPTIONS
  const args=['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--force-device-scale-factor=1']
  if(process.argv.includes('--performance'))args.push('--disable-renderer-backgrounding',
    '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows',
    '--disable-features=CalculateNativeWinOcclusion,IntensiveWakeUpThrottling')
  const child=spawn(join(path,'Pineveil.exe'),args,{
    env,cwd:out,windowsHide:true,stdio:['ignore','pipe','pipe']
  })
  const closed=once(child,'exit')
  // This watchdog can only target the specific test subprocess. Leave no
  // orphaned window if Chromium is too overloaded to answer CDP commands.
  const stop=()=>{if(child.exitCode===null)child.kill()}
  const watchdog=setTimeout(stop,12*60*1000)
  process.once('exit',stop)
  let browser,p
  const errors=[]
  try{
    let address
    child.stdout.on('data',chunk=>console.log(String(chunk).trim()))
    child.stderr.on('data',chunk=>{
      const text=String(chunk)
      address??=text.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/)?.[1]
      if(!text.includes('DevTools listening'))console.log(text.trim().slice(0,320))
    })
    for(let i=0;i<1800&&!address&&child.exitCode===null;i++)await delay(100)
    assert.ok(address,'The isolated executable did not initialize')
    browser=await chromium.connectOverCDP(address,{timeout:180000})
    // Let the packaged application's download policy handle the export.
    // Playwright otherwise overrides it when attaching to a browser.
    const protocol=await browser.newBrowserCDPSession()
    await protocol.send('Browser.setDownloadBehavior',{behavior:'default'})
    await protocol.detach()
    const context=browser.contexts()[0]
    p=context.pages()[0]??await context.waitForEvent('page',{timeout:180000})
    p.setDefaultTimeout(180000)
    p.on('dialog',dialog=>dialog.type()==='beforeunload'?dialog.accept():dialog.dismiss())
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
    p.on('response',r=>{if(r.status()>=400){errors.push(r.status()+' '+r.url());console.error(errors.at(-1))}})
    p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ABORTED'))console.error('Failed:',r.url(),r.failure())})
    p.on('console',m=>{if(m.type()==='error'||m.text().includes('造型资源未能装配'))errors.push(m.text().slice(0,260))})
    await p.waitForURL('https://pineveil.invalid/')
    console.log('Initial page and modules')
    await p.waitForSelector('#transfer')
    assert.equal(await p.evaluate(()=>typeof window.require),'undefined')
    await check(p)
    assert.deepEqual(errors,[])
  }catch(e){
    console.error(e.message,errors)
    console.error(await Promise.race([delay(2500,'No page response'),p?.evaluate(()=>[location.href,document.body.innerText.slice(0,200)]).catch(()=>[])]))
    throw e
  }finally{
    if(p&&!p.isClosed()){
      // Request a native window close. CDP Target.closeTarget can leave
      // the enclosing BrowserWindow alive after it detaches the page.
      await Promise.race([p.evaluate(()=>window.close()).catch(()=>{}),delay(15000,null,{ref:false})])
    }
    await browser?.close().catch(()=>{})
    const result=await Promise.race([closed,delay(60000,null,{ref:false})])
    if(!result)stop()
    clearTimeout(watchdog)
    process.off('exit',stop)
    assert.equal(result?.[0],0,'The application must shut down when its window closes')
  }
}

if(process.argv.includes('--performance')){
  const {measure}=await import('./performance.mjs')
  await play(p=>measure(p,path,out))
  process.exit(0)
}

if(process.env.PINEVEIL_CAMERA_PROBE){
  await play(async p=>{
    const report=await p.evaluate(async()=>{
      const canvas=document.createElement('canvas')
      canvas.width=256
      canvas.height=144
      const g=canvas.getContext('2d')
      const {film}=await import('/src/ui/camera-media.js')
      let frame=0
      const timer=setInterval(()=>{g.fillStyle='hsl('+(frame++*9)+' 70% 40%)';g.fillRect(0,0,256,144)},40)
      const info={day:1,minute:1020,view:'room',zone:'hall',light:false,width:256,height:144}
      return await new Promise((resolve,reject)=>{
        const recording=film(canvas,info,resolve,()=>reject(Error('Recording failed')))
        setTimeout(()=>{clearInterval(timer);recording.stop()},3500)
      })
    })
    assert.equal(report.ext,'webm')
    console.log('PASS WebM recording')
    await p.click('#transfer')
    await p.click('#export:not(:empty)')
    await p.waitForTimeout(2000)
    assert.ok((await readdir(out)).some(n=>n.endsWith('.json')),'Transfer export')
    console.log('PASS export')
  })
  process.exit(0)
}

const read=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')))
const ready=async p=>{
  await p.waitForSelector('#stage[data-world=estate]',{timeout:260000})
  await campaignReady(p)
  assert.equal(await p.evaluate(()=>document.querySelector('#stage').width>=1200),true)
}
let save
await play(async p=>{
  console.log('Title')
  await p.evaluate(()=>performance.setResourceTimingBufferSize(1500))
  await p.click('[data-cmd=new]')
  await p.click('[data-cmd=enter]')
  console.log('Starting campaign')
  await ready(p)
  save=await read(p)
  assert.ok(save.estate.people.zhou)
  await p.screenshot({path:join(out,'manor.jpg'),quality:92})
  console.log('3D room and save',save.estate.seed)
  await p.click('[data-cam=open]')
  assert.equal(await p.locator('#sounds [data-cue=bell],#sounds [data-sound=bell]').count(),0)
  await p.waitForFunction(()=>{
    const shutter=document.querySelector('#fieldCamera [data-cam=photo]')
    if(!shutter)return false
    const r=shutter.getBoundingClientRect()
    return shutter.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  })
  await p.click('[data-cam=photo]')
  await p.waitForSelector('[data-cam=photo]:enabled')
  assert.equal(await p.evaluate(async()=>(await fetch('/camera').then(r=>r.json()))[0]?.ext),'jpg')
  const [chunk]=await Promise.all([
    p.waitForResponse(r=>/\/camera\/[\da-f-]+\/0$/.test(r.url())),
    p.click('[data-cam=video]'),
    p.waitForSelector('#fieldCamera.recording')
  ])
  assert.equal(chunk.status(),200)
  console.log('First recording chunk')
  await p.click('[data-cam=video]')
  await p.waitForSelector('#fieldCamera.recording',{state:'hidden'})
  await p.click('[data-cam=close]')
  const [status,type]=await p.evaluate(async()=>{
    const list=await fetch('/camera').then(r=>r.json())
    const video=list.find(a=>a.ext==='webm')
    const range=await fetch('/camera/'+video.id,{headers:{Range:'bytes=0-23'}})
    return [range.status,range.headers.get('content-type')]
  })
  assert.deepEqual([status,type],[206,'video/webm'])
  console.log('Photo, game recording and byte ranges')
  if(!process.env.PINEVEIL_QUICK){
    await walkToGate(p)
    await p.waitForSelector('#verbs:visible')
    await p.keyboard.press('e')
    await p.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
    await p.screenshot({path:join(out,'guest.jpg'),quality:92})
    await p.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('.strand')))
    await p.keyboard.press('Escape')
    await p.waitForSelector('body[data-view=room]')
    console.log('High detail visitor and return')
  }
})
await play(async p=>{
  const existing=await read(p)
  assert.equal(existing.estate.seed,save.estate.seed)
  assert.equal(await p.evaluate(async()=> (await fetch('/camera').then(r=>r.json())).length),2)
  await p.click('#transfer')
  await p.waitForSelector('#file',{state:'attached'})
  await p.click('#export:not(:empty)')
  let exported
  for(let i=0;i<100&&!exported;i++){
    const name=(await readdir(out)).find(n=>/^Pineveil-\d+\.json$/.test(n))
    // Windows can list the download before Electron releases its file handle.
    if(name){
      try{exported=JSON.parse(await readFile(join(out,name),'utf8'))}
      catch(error){
        if(error.code!=='EBUSY'||i===99)throw error
      }
    }
    if(!exported)await delay(150)
  }
  assert.equal(exported?.auto?.estate.seed,existing.estate.seed)
  const choose=data=>p.locator('#file').setInputFiles({name:'Pineveil-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await choose({format:'Pineveil-v1',collection:[],auto:{version:0}})
  await p.waitForSelector('output:not(:empty)')
  assert.equal(await p.locator('#import').isVisible(),false)
  assert.deepEqual(await read(p),existing)
  const transfer={...exported,collection:['keeper'],manual:save}
  await choose(transfer)
  await p.waitForSelector('#choices input')
  assert.deepEqual(await p.locator('#choices input').evaluateAll(all=>all.map(box=>box.checked)),[false,true,true])
  await p.click('#import')
  assert.deepEqual(await read(p),existing)
  assert.ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.collection')).includes('keeper')))
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.manual'))),save)
  await p.click('#back')
  await p.click('[data-cmd=continue]')
  await p.waitForSelector('#stage[data-world=estate]',{timeout:260000})
  assert.equal((await read(p)).estate.seed,save.estate.seed)
  console.log('PASS fresh process, migration with protected slot, continue, media')
})
