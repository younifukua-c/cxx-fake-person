import {campaignReady} from './gate-input.mjs'
// Reproduce the playable, pre-migration reference. Never use the player's server or profile.
import {chromium} from 'playwright-core'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {cpus} from 'node:os'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {instrumentMaterials,recordMaterials} from './estate-materials.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
const port=2097
async function version(){
  const paths=['public','src','portrait-studio','server.mjs','package*.json']
  const changed=git('ls-files','--modified','--others','--exclude-standard','-z','--',...paths)
  const files={}
  for(const path of changed.split('\0').filter(Boolean)){
    const data=await readFile(root+path).catch(e=>{if(e.code!=='ENOENT')throw e})
    files[path]=data?createHash('sha256').update(data).digest('hex'):'deleted'
  }
  return {commit:git('rev-parse','HEAD'),staged:git('diff','--cached','--raw','--no-abbrev','--',...paths),files}
}
const source=await version()
const id=process.argv[2]
assert.match(id||'',/^[a-z0-9][a-z0-9_-]{0,47}$/i,'Pass a new run name to preserve earlier evidence')
const parent='E:/temp/Pineveil/VisualSystem'
const out=parent+'/'+id
await mkdir(parent,{recursive:true})
await mkdir(out)
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out,PORT:String(port),CHROME_CHANNEL:'chrome',
  PINEVEIL_TEST_TIMEOUT:process.env.PINEVEIL_TEST_TIMEOUT||'90000'})
const server=spawn(process.execPath,['server.mjs'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','inherit']})
const end=once(server,'exit')
const base='http://127.0.0.1:'+port+'/'
async function test(name,args,folder){
  const proc=spawn(process.execPath,['tests/'+name+'.mjs',...args],{cwd:root,windowsHide:true,
    env:{...process.env,INSPECTION_OUTPUT:out+'/'+folder,FRAMES:'180',VIEWS:'daily,wide',SCALE:'1',FROM_TITLE:'0'},
    stdio:['ignore','pipe','inherit']})
  let log=''
  proc.stdout.on('data',data=>{log+=data;process.stdout.write(data)})
  const [code]=await once(proc,'exit')
  await writeFile(out+'/'+folder+'.log',log)
  assert.equal(code,0,name)
}

// Only sample the actual world draw, before UI compositing. Don't set time,
// pose, scale, visibility, light intensity or any player state.
function sample(renderer,scene,camera,frame,darkness){
  if(!window.readLens)return
  const lights=[]
  let lit=0,environmentMaps=0
  scene.traverseVisible(o=>{
    if(o.isLight)lights.push({type:o.type,shadow:o.castShadow,intensity:o.intensity})
    if(o.isMesh)for(const m of [o.material].flat()){
      if(m.isMeshStandardMaterial)lit++
      if(m.envMap)environmentMaps++
    }
  })
  window.lensRecord={frame:{x:frame.x,y:frame.y,scale:frame.scale},projection:camera.type,
    view:camera.projectionMatrix.toArray(),transform:camera.matrixWorld.toArray(),darkness,
    size:[renderer.domElement.width,renderer.domElement.height],toneMapping:renderer.toneMapping,
    exposure:renderer.toneMappingExposure,output:renderer.outputColorSpace,environment:!!scene.environment,
    lit,environmentMaps,lights}
  window.readLens=false
}
async function capture(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    const viewport={width:1600,height:900}
    const page=await browser.newPage({viewport,deviceScaleFactor:1})
    page.setDefaultTimeout(75000)
    const errors=[]
    page.on('pageerror',e=>{if(!errors.length)console.error(e.stack);errors.push(e.message)})
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
    await instrumentMaterials(page,sample)
    console.log('Loading',base,source)
    await page.goto(base+'?campaign=0&new=1')
    await page.waitForSelector('canvas[data-world=estate]')
    await campaignReady(page)
    await page.waitForLoadState('networkidle')
    const shots={}
    async function shot(name){
      await page.evaluate(()=>{window.readLens=true})
      await page.waitForFunction(()=>!window.readLens,null,{timeout:6000})
      shots[name]=await page.evaluate(()=>window.lensRecord)
      await page.screenshot({path:out+'/'+name+'.png'})
    }
    await shot('daily')
    await page.keyboard.press('Home')
    await page.waitForTimeout(500)
    await shot('wide')
    await recordMaterials(page,out)
    for(const [name,x,y,zoom] of [['hearth',329,273,660],['porch',920,447,565]]){
      await page.keyboard.press('Home')
      await page.mouse.move(x,y)
      await page.mouse.wheel(0,-zoom)
      await page.waitForTimeout(720)
      await shot(name)
    }
    assert.deepEqual(errors,[])
    const entries=JSON.parse(await readFile(out+'/materials.json','utf8'))
    const textured=entries.filter(e=>e.type==='textured')
    const sets=textured.filter(e=>e.maps.map&&e.maps.normalMap&&e.maps.roughnessMap)
    const surface={mounted:entries.length,textured:textured.length,
      baseNormalRough:sets.length,solidPerson:entries.filter(e=>e.type==='solid'&&e.owner.includes('person')).length}
    return {source,chrome:browser.version(),cpu:cpus()[0].model,viewport,shots,surface}
  }finally{await browser.close()}
}
try{
  const ready=await Promise.race([once(server.stdout,'data').then(([data])=>String(data)),end.then(()=>null)])
  assert.ok(ready?.includes(base),'Isolated server could not bind port '+port)
  const result=await capture()
  await writeFile(out+'/baseline.json',JSON.stringify(result,null,2))
  await test('estate-performance',[],'performance')
  if(process.argv.includes('--record'))await test('continuous',['--record'],'interaction')
  const after=await version()
  await writeFile(out+'/check.json',JSON.stringify(after,null,2))
  assert.deepEqual(after,source,'The game changed during capture')
  console.log('Saved',out)
}finally{
  if(server.exitCode===null)server.kill()
  await end
}
