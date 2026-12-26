// Hold a real loading view at one milestone to exercise slow-storage behaviour.
// This fixture measures layout and transitions, never elapsed startup time.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'

const out=resolve(process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Opening/loading')
assert.match(out,/^E:[\\/]/i)
await mkdir(out,{recursive:true})
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
  args:['--disable-gpu','--disk-cache-dir='+out+'/chrome','--disable-breakpad']})
const page=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
await page.route('**/src/vigil.js',route=>route.fulfill({contentType:'application/javascript',body:`
  import {loadingScene} from '/src/ui/loading-scene.js'
  import {loadLanguage} from '/src/languages.js'
  const scene=document.querySelector('#opening')
  document.documentElement.lang=await loadLanguage(location.search.slice(1))
  document.body.dataset.view='loading'
  scene.dataset.shot='arrive'
  window.loader=loadingScene(scene,true)
  loader.progress('cast')
  loader.progress('estate')
`}))
const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:95})
const url='http://127.0.0.1:'+(process.env.PORT||2050)+'/?'
const note=page.locator('.travelNote p')
const scale=()=>page.locator('.travelLine i').evaluate(i=>new DOMMatrixReadOnly(getComputedStyle(i).transform).a)
async function checkText(){
  const a=await note.boundingBox(),b=await page.locator('.estateLoading').boundingBox()
  assert.ok(a.x+a.width<b.x&&a.y+a.height<= (await page.locator('.travelLine').boundingBox()).y+1)
  assert.ok(await note.evaluate(p=>Number(getComputedStyle(p).opacity)>.9))
}
try{
  await page.goto(url+'zh')
  const first=await note.textContent()
  const x=await scale()
  await page.waitForTimeout(1050)
  await checkText()
  assert.ok(await scale()>x)
  await shot('hall')
  await page.waitForFunction(()=>document.querySelector('.arrivalView.lit')&&
    Number(getComputedStyle(document.querySelector('.arrivalView')).opacity)>.95)
  await checkText()
  assert.notEqual(await note.textContent(),first)
  assert.ok(await scale()<.73)
  assert.equal(await page.locator('[role=progressbar]').getAttribute('aria-valuenow'),'2')
  await shot('porch')
  await page.evaluate(()=>loader.progress('lights'))
  await page.waitForSelector('.arrivalView',{state:'detached'})
  await checkText()
  await shot('return')
  await page.evaluate(()=>loader.progress('render'))
  await page.waitForTimeout(320)
  assert.equal(await scale(),1)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:1024,height:576})
  await page.goto(url+'en')
  await note.waitFor()
  await page.waitForTimeout(6650)
  await checkText()
  assert.match(await note.textContent(),/family/i)
  assert.equal(await page.locator('.arrivalView').count(),0)
  assert.equal(await scale(),.27)
  await shot('english-still')
  assert.deepEqual(errors,[])
  console.log('PASS held loading view, tip cycle, stage bounds, crossfade, reduced motion and text layout')
}finally{await browser.close()}
