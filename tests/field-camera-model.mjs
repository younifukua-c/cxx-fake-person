// Render the same live HUD surface at native size, independently of game saves.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium} from 'playwright-core'
import {playURL,outputFor} from './play-session.mjs'

const out=resolve(outputFor('field-camera-model'))
if(process.platform==='win32')assert.match(out,/^E:[\\/]/i)
await mkdir(out,{recursive:true})
Object.assign(process.env,{TMP:out,TEMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu',
  '--disable-dev-shm-usage','--disk-cache-dir='+resolve(out,'model-cache')
]})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:900,height:580}})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text())})
  page.on('response',r=>{if(!r.ok()&&!r.url().endsWith('/favicon.ico'))errors.push(r.url())})
  await page.goto(playURL+'/field-camera.css')
  await page.setContent(`<style>body{margin:0;background:linear-gradient(15deg,#241d17,#353838)}</style><canvas></canvas>`)
  const hide=['normal','base'].map(layer=>page.waitForResponse(r=>r.url().includes('brown_leather-'+layer)))
  await page.evaluate(async()=>{
    const {fieldCamera}=await import('/src/render/field-camera.js')
    window.project=fieldCamera(document.querySelector('canvas'))
    window.project(0)
  })
  await Promise.all(hide)
  await page.waitForLoadState('networkidle')
  const snapshots=[
    ['front',0],['rear',1],['turn',.42],['controls',1,.42,.76],
    ['lens',1,Math.PI,0],['grip',1,-2.43,.27],['lamp',0],['base',1,-.29,-.68]
  ]
  for(const [name,...pose] of snapshots){
    const pixels=await page.evaluate(({pose,name})=>{
      window.project.status(name==='lamp',name==='lamp',false)
      window.project(...pose)
      const canvas=document.querySelector('canvas')
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.canvas.width=canvas.width;ctx.canvas.height=canvas.height
      ctx.drawImage(canvas,0,0)
      const w=canvas.width,h=canvas.height
      const rgba=ctx.getImageData(0,0,w,h).data
      let count=0,touch=0
      for(let i=0;i<w*h;i++)if(rgba[4*i+3]){
        count++
        if(i<w||i>=w*(h-1)||i%w===0||i%w===w-1)touch++
      }
      return {count,touch}
    },{pose,name})
    await page.screenshot({path:resolve(out,name+'.png')})
    assert.equal(pixels.touch,0,name+' clipped')
    assert.ok(pixels.count>80000,name+' too small')
    assert.deepEqual(errors,[])
  }
  await page.close()
  await controls(browser,errors,process.argv.includes('--large'))
  await writeFile(resolve(out,'model.json'),JSON.stringify({errors,snapshots},null,2))
  assert.deepEqual(errors,[])
  console.log('Camera model:',snapshots.length,'poses')
}finally{await browser.close()}

async function controls(browser,errors,large){
  const viewport=large?{width:7680,height:4320}:{width:1440,height:810}
  const page=await browser.newPage({viewport})
  page.on('pageerror',e=>errors.push(String(e)))
  await page.goto(playURL+'/field-camera.css')
  await page.setContent(`<link rel="stylesheet" href="/vigil.css">
    <link rel="stylesheet" href="/field-camera.css">
    <link rel="stylesheet" href="/manor-hud.css">
    <body data-run="true" data-view="room"><main id="game" style="background:#24221f">
      <canvas id="stage" width="640" height="360"></canvas><div id="toast"></div>
    </main></body>`)
  await page.evaluate(async()=>{
    const {handCamera}=await import('/src/ui/field-camera.js')
    const stage=document.querySelector('#stage')
    const ctx=stage.getContext('2d')
    ctx.fillStyle='#23282a'
    ctx.fillRect(0,0,640,360)
    window.cam=handCamera(stage,()=>!!window.busy)
    window.feed=()=>window.cam.frame('room','hall',5,18*60+37)
    window.feed()
  })
  const model=page.locator('#fieldCamera.modeled')
  await model.waitFor()
  await page.waitForLoadState('networkidle')
  const snap=name=>model.screenshot({path:resolve(out,name+'-'+viewport.width+'.png')})
  await snap('closed')
  await page.keyboard.press('g')
  await page.locator('.camBack:visible').waitFor()
  await page.evaluate(()=>window.feed())
  await page.locator('.camClock:not(:empty)').waitFor()
  const resolution=await page.evaluate(()=>[...document.querySelectorAll('#fieldCamera canvas')].map(c=>[c.width,c.clientWidth]))
  for(const [width,layout] of resolution)assert.ok(width>=layout,JSON.stringify(resolution))
  await snap('display')
  const area=await page.locator('.camScreen').boundingBox()
  const y=area.y+area.height*.52
  await page.mouse.move(area.x+area.width*.9,y)
  await page.mouse.down()
  await page.mouse.move(area.x-area.width*.23,y+area.height*.34)
  await page.locator('.camBack.turning').waitFor({state:'attached'})
  await snap('hand')
  await page.mouse.up()
  await page.locator('.camBack.turning').waitFor({state:'detached'})
  await page.locator('[data-cam=light]').click()
  assert.equal(await page.evaluate(()=>window.cam.lit),true)
  await page.evaluate(()=>{window.busy=true;window.cam.suspend(false,false,false)})
  assert.equal(await page.evaluate(()=>window.cam.lit),false)
  await page.locator('#fieldCamera[data-busy]:not(.open)').waitFor()
  console.log('HUD dimensions',viewport.width,resolution)
}
