import {campaignReady} from './gate-input.mjs'
// Isolated campaign reference, not a performance run. The original 1672x941
// camera and its input mapping remain intact. Only the test canvas gets 8K.
import {chromium} from 'playwright-core'
import {execFileSync,spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const viewport={width:7680,height:4320},size=[viewport.width,viewport.height]
const port=2198,base='http://127.0.0.1:'+port+'/'
const parent='E:/temp/Pineveil/VisualSystem',id=process.argv[2]
assert.match(id||'',/^[a-z0-9][a-z0-9_-]{0,47}$/i,'Supply a fresh run name')
assert.equal(process.platform,'win32','Requires the E: evidence drive')
const out=parent+'/'+id
await mkdir(parent,{recursive:true})
await mkdir(out)
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out,PORT:String(port)})
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true}).trimEnd()
const hash=data=>createHash('sha256').update(data).digest('hex')
async function version(){
  const paths=['src','public','portrait-studio','server.mjs','package*.json','tests/visual-reference-8k.mjs']
  const pathsChanged=git('ls-files','--modified','--others','--exclude-standard','-z','--',...paths)
  const files={}
  for(const path of pathsChanged.split('\0').filter(Boolean)){
    const data=await readFile(root+path).catch(e=>{if(e.code!=='ENOENT')throw e})
    files[path]=data?hash(data):'deleted'
  }
  return {commit:git('rev-parse','HEAD'),staged:git('diff','--cached','--raw','--no-abbrev','--',...paths),files}
}
const reference='docs/visual-baseline-e9fe625.json'
const baseline=JSON.parse(await readFile(root+reference,'utf8'))
const report={ok:false,source:await version(),workingTree:git('status','--short','--branch'),
  reference,referenceUse:'camera framing only',viewport,base,shots:{},errors:[],instrumentation:{}}
const save=()=>writeFile(out+'/reference.json',JSON.stringify(report,null,2))
await save()

// Inspect the real default framebuffer immediately after the estate draw,
// before the game copies it at 1:1 into the HUD canvas.
function observe(renderer,canvas,camera,frame,darkness){
  if(!window.requestLens)return
  const gl=renderer.getContext()
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  const rect=canvas.getBoundingClientRect()
  window.lens8k={frame:{x:frame.x,y:frame.y,scale:frame.scale},projection:camera.type,
    view:camera.projectionMatrix.toArray(),transform:camera.matrixWorld.toArray(),darkness,
    size:[renderer.domElement.width,renderer.domElement.height],canvas:[canvas.width,canvas.height],
    css:[rect.x,rect.y,rect.width,rect.height],drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
    viewport:Array.from(gl.getParameter(gl.VIEWPORT)||[]),lost:gl.isContextLost(),
    screen:!renderer.getRenderTarget()&&!gl.getParameter(gl.FRAMEBUFFER_BINDING),
    renderer:debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    maxRenderbuffer:gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),maxTexture:gl.getParameter(gl.MAX_TEXTURE_SIZE)}
  window.requestLens=false
}
async function intercept(page,name,marker,replacement){
  await page.route('**/src/render/'+name+'.js*',async route=>{
    try{
      const response=await route.fetch(),original=await response.text()
      const match=original.includes('\r\n')?marker.replaceAll('\n','\r\n'):marker
      assert.equal(original.split(match).length,2,'Unexpected '+name+' source')
      const body=original.replace(match,()=>replacement)
      report.instrumentation[name]={original:hash(original),served:hash(body),marker:match,replacement}
      await route.fulfill({response,body})
    }catch(error){
      report.errors.push(String(error))
      await route.abort()
    }
  })
}
async function capture(browser){
  const page=await browser.newPage({viewport,deviceScaleFactor:1,serviceWorkers:'block'})
  page.setDefaultTimeout(120000)
  page.on('pageerror',error=>report.errors.push(String(error)))
  page.on('response',response=>{if(response.status()>=400)report.errors.push(response.status()+' '+response.url())})
  await intercept(page,'illustration',
    'const scale=clamp(rect.width*devicePixelRatio/W,1,1.85)\n    canvas.width=Math.round(W*scale)\n    canvas.height=Math.round(H*scale)',
    `const pixelX=${viewport.width}/W,pixelY=${viewport.height}/H
    canvas.width=Math.round(W*pixelX)
    canvas.height=Math.round(H*pixelY)`)
  const draw='renderer.render(world.scene,camera)'
  await intercept(page,'estate-view',draw,draw+';('+observe+')(renderer,c.canvas,camera,frame,darkness)')
  await page.goto(base+'?campaign=0&new=1')
  await page.waitForSelector('canvas[data-world=estate]')
  await campaignReady(page)
  await page.waitForLoadState('networkidle')
  async function shot(name){
    const ref=baseline.captures[name]
    await page.evaluate(()=>{window.requestLens=true})
    await page.waitForFunction(()=>window.requestLens===false)
    const record=report.shots[name]=await page.evaluate(()=>window.lens8k)
    const {frame}=record
    assert.ok(!record.lost&&record.screen,`${name}: no active WebGL screen`)
    for(const key of ['drawingBuffer','size','canvas'])
      assert.deepEqual(record[key],size,`${name}: ${key} ${record[key]} is not native 7680x4320`)
    assert.deepEqual(record.viewport,[0,0,...size],name+': WebGL viewport is not full 8K')
    assert.equal(record.projection,ref.projection)
    const [w,h]=ref.size
    const drift=([x,y])=>Math.hypot(
      ((frame.x-ref.frame.x)+x*(frame.scale-ref.frame.scale))*viewport.width/w,
      ((frame.y-ref.frame.y)+y*(frame.scale-ref.frame.scale))*viewport.height/h)
    record.landmarkErrorPx=Object.fromEntries(Object.entries({
      entry:[1455,823],hearth:[435,444],start:[1020,674],cup:[819,280]
    }).map(([key,point])=>[key,drift(point)]))
    assert.ok(Math.max(...Object.values(record.landmarkErrorPx))<5,name+': camera drift over 5 pixels')
    const png=await page.screenshot({path:out+'/'+name+'.png',type:'png',scale:'device'})
    record.png=[png.readUInt32BE(16),png.readUInt32BE(20)]
    assert.deepEqual(record.png,size)
    record.sha256=hash(png)
    await save()
    console.log(name,record.drawingBuffer.join('x'),record.sha256)
  }
  await shot('daily')
  await page.keyboard.press('Home')
  await page.waitForTimeout(500)
  await shot('wide')
  const wide=baseline.captures.wide.frame
  for(const name of ['hearth','porch']){
    const {frame,size:[w,h]}=baseline.captures[name]
    const ratio=frame.scale/wide.scale
    const [x,y,width,height]=report.shots.wide.css
    await page.keyboard.press('Home')
    // Invert manorCamera.zoom to find the original world-space wheel anchor.
    await page.mouse.move(x+width*(frame.x-wide.x*ratio)/(1-ratio)/w,
                          y+height*(frame.y-wide.y*ratio)/(1-ratio)/h)
    await page.mouse.wheel(0,-Math.round(Math.log(ratio)/.00196))
    await page.waitForTimeout(720)
    await shot(name)
  }
  assert.deepEqual(report.errors,[])
}

const server=spawn(process.execPath,['server.mjs'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','inherit']})
const end=once(server,'exit')
let browser
try{
  const ready=await Promise.race([once(server.stdout,'data').then(([chunk])=>String(chunk)),end.then(()=>null)])
  assert.ok(ready?.includes(base),'Cannot bind isolated server '+base)
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/cache','--disable-breakpad']})
  report.chrome=browser.version()
  await capture(browser)
  report.after=await version()
  assert.deepEqual(report.after,report.source,'Game source changed during capture')
  report.ok=true
  console.log('Saved',out)
}catch(error){
  report.failure=String(error)
  console.error('8K reference failed',report.failure,report.errors,out)
  process.exitCode=1
}finally{
  try{await browser?.close()}finally{
    if(server.exitCode===null)server.kill()
    await end
    await save()
  }
}
