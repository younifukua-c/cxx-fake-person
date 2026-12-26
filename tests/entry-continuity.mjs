import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/EntryContinuity'
assert.match(out,/^E:[\\/]/i)
await mkdir(out,{recursive:true})
Object.assign(process.env,{TMP:out,TEMP:out,TMPDIR:out})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--disk-cache-dir='+out+'/chrome']})
const p=await browser.newPage({viewport:{width:1440,height:810}})
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||60000))
const base='http://127.0.0.1:'+(process.env.PORT||2050)+'/'
const errors=[],requests=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])})
p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
p.on('request',r=>requests.push(new URL(r.url()).pathname))
const button=id=>p.locator('[data-cmd="'+id+'"]:visible').first()
const click=id=>button(id).click()
const key=k=>p.keyboard.press(k)
const room=()=>p.locator('body[data-view=room] #opening[hidden]').waitFor({state:'attached'})
const state=key=>new URL(p.url()).searchParams.get(key)
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:94})
const optionsOff=async()=>{
  for(const id of ['sound','motion'])assert.equal(await button(id).locator('small').getAttribute('data-on'),'false')
  assert.ok(await p.locator('body').evaluate(el=>el.classList.contains('still')))
}

async function preferences(){
  await p.goto(base+'?campaign=0&lang=zh-CN&style=woodcut&resolution=8k')
  await click('settings')
  await click('sound')
  await click('motion')
  await optionsOff()
  await click('back')
  await click('new')
  await room()
  assert.ok(!requests.some(url=>url.endsWith('/dairy.glb')))
  await p.locator('#tools [data-do=pause]').click()
  await click('page settings')
  await optionsOff()
  await click('language')
  await p.locator('html[lang=en-US] #folio .pauseLayout').waitFor()
  assert.match(await p.locator('#heatChip').textContent(),/Spring|Summer|Autumn|Fall|Winter/i)
  assert.equal(await p.locator('#fieldCamera [data-cam=photo]').getAttribute('aria-label'),'Photo')
  assert.equal(await p.locator('#cameraRoll strong').textContent(),'Card')
  assert.match(await p.locator('#places [data-item=map]').getAttribute('aria-label'),/table/i)
  assert.doesNotMatch(await p.locator('#heatPanel .heatTitle').textContent(),/\p{Script=Han}/u)
  await key('Escape')
  await p.locator('#folio[data-page=pause]').waitFor()
  await key('Escape')
  await p.locator('#folio').waitFor({state:'hidden'})
  await key('v')
  await p.waitForURL(url=>!url.searchParams.has('style'))
  await p.locator('#stage[data-world=estate][width="7680"][height="4320"]').waitFor()
  assert.equal(state('lang'),'en-US')
  assert.match(await p.locator('#lifeTools').textContent(),/My status|People/)
  const bell=p.locator('[data-cue=bell]')
  assert.match(await bell.getAttribute('aria-label'),/The bell.*Click to answer/)
  const labels=await p.locator('#help,#lifeTools,#sounds,#heatChip,#line .manorGuide').allTextContents()
  assert.doesNotMatch(labels.join(' '),/[\u4e00-\u9fff]/)
  assert.ok(await p.evaluate(()=>{
    const hint=document.querySelector('#line .manorGuide')?.getBoundingClientRect()
    const notice=document.querySelector('#toast').getBoundingClientRect()
    return !hint?.height||!notice.height||hint.y>=notice.bottom
  }),'Style confirmation covers walk help')
  for(const file of ['dairy.glb','farm-hen.glb','mallard-duck.glb','woodland-leaf-diff.webp','orchard-leaf-diff.webp']){
    assert.equal(requests.filter(url=>url.endsWith('/'+file)).length,1,file)
  }
  await shot('sculpt')
  await p.locator('#tools [data-do=pause]').click()
  await click('home')
  await click('settings')
  await optionsOff()
  assert.equal(state('resolution'),'8k')
  assert.equal(state('lang'),'en-US')
  await shot('settings')
  console.log('PASS menu, mute, motion, language, woodcut to estate, 8K and return')
}

async function interruptedVisit(){
  // Hold just the first visitor texture so Esc occurs inside the asynchronous
  // show, then let the real response complete while viewing a different actor.
  const hold=Promise.withResolvers()
  const texture='**/inspect-gu-color.webp'
  await p.route(texture,async route=>{await hold.promise;await route.continue()},{times:1})
  await p.goto(base+'?seed=0&lang=en-US')
  await room()
  const request=p.waitForRequest(texture)
  await key('e')
  await request
  try{
    await p.locator('body[data-orbit=pending]').waitFor()
    await key('Escape')
    await room()
    assert.ok(!await p.locator('#stage').getAttribute('data-sculpt'))
    await p.locator('[data-person=dad]').waitFor({state:'attached'})
    const hit=await p.waitForFunction(()=>{
      const box=document.querySelector('[data-person=dad]').getBoundingClientRect()
      for(const t of [.36,.25,.51,.6]){
        const x=box.x+box.width/2,y=box.y+t*box.height
        if(document.elementFromPoint(x,y)?.id==='stage')return [x,y]
      }
    })
    await p.mouse.click(...await hit.jsonValue())
    await p.locator('#verbs [data-do=watch]').click()
    await p.locator('body[data-orbit]').waitFor()
  }finally{hold.resolve()}
  await p.locator('body[data-orbit=true] #stage[data-sculpt=MH_ZhouJianshan]').waitFor()
  await p.waitForLoadState('networkidle')
  assert.equal(await p.locator('#stage').getAttribute('data-sculpt'),'MH_ZhouJianshan')
  await shot('after-cancel')
  await key('Escape')
  await room()
  console.log('PASS first observation cancelled, switched visitor to father, returned')
}

try{
  await preferences()
  await interruptedVisit()
  assert.deepEqual(errors,[])
}catch(error){
  console.error(p.url(),errors)
  await shot('failure')
  throw error
}finally{await browser.close()}
