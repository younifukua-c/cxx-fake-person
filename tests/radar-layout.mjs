// Isolate layout from 3D frame costs. Exercise the real sheets, styles and state.
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import assert from 'node:assert/strict'

const out=process.env.TEMP
assert.match(out,/^E:[\\/]temp[\\/]Pineveil[\\/]LivingEstate[\\/]radar-[a-z0-9-]+$/i)
await mkdir(out)
Object.assign(process.env,{TMP:out,TMPDIR:out,PORT:'2193'})
const server=spawn(process.execPath,['server.mjs'],{windowsHide:true,stdio:['ignore','pipe','inherit']})
const end=once(server,'exit')
let browser
try{
  const url='http://127.0.0.1:2193/'
  const ready=await Promise.race([once(server.stdout,'data').then(([chunk])=>String(chunk)),end.then(()=>null)])
  assert.ok(ready?.includes(url))
  browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--disable-gpu','--disk-cache-dir='+out+'/chrome','--disable-breakpad']})
  const p=await browser.newPage()
  const errors=[]
  p.setDefaultTimeout(8500)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await p.route('**/src/vigil.js',r=>r.fulfill({contentType:'application/javascript',body:`
    import {newHousehold} from '/src/core/household.js'
    import {estate} from '/src/core/estate.js'
    import {initLife} from '/src/core/daily-life.js'
    import {loadLanguage} from '/src/languages.js'
    import {naturePanel} from '/src/ui/nature-panel.js'
    import {installParameters} from '/src/ui/estate-parameters.js'
    await loadLanguage('zh')
    const w=newHousehold(0),s=estate(w)
    initLife(s,w)
    document.querySelector('#opening').hidden=true
    document.body.dataset.view='room'
    document.querySelector('#lifeHud').hidden=false
    const personal=naturePanel(document.querySelector('#naturePanel'),s,w,()=>{})
    personal.toggle()
    personal.update({x:0,y:0,scale:1},1)
    installParameters(new URL(location),()=>({run:s,world:w,fixtures:[]}))
  `}))
  for(const [width,height] of [[1280,720],[1672,941],[2560,1440]]){
    await p.setViewportSize({width,height})
    await p.goto(url+'?stats=edit')
    const owner=p.locator('#naturePanel')
    const host=p.locator('#estateParameters')
    await host.locator('.trigger').click()
    await host.locator('[data-tab=person]').click()
    for(const [mode,svg] of [['self',owner.locator('.selfRadar svg')],['truth',host.locator('.traitRadar svg')]]){
      const size=await svg.boundingBox()
      assert.ok(size.width>=200&&size.height>130,JSON.stringify(size))
      assert.equal(await svg.locator('text').count(),12)
      if(mode==='truth')assert.match(await svg.getAttribute('aria-label'),/智力 \d+/)
      else assert.equal(await owner.locator('[data-field=looks],[data-field=iq]').count(),0)
      await svg.screenshot({path:out+'/'+mode+'-'+width+'.png'})
      console.log(width,mode,Math.round(size.width),Math.round(size.height))
    }
  }
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  if(server.exitCode===null)server.kill()
  await end
}
