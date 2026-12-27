import {campaignReady} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {usePlace} from './place-input.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/ManorOpening/directory'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const snap=id=>p.screenshot({path:out+'/'+id+'.jpg',quality:96})
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1&lang=en-US')
  await campaignReady(p)
  assert.equal(await p.locator('html').getAttribute('lang'),'en-US')
  await usePlace(p,'phone','directory')
  const input=p.locator('#phoneSearch'),entries=p.locator('.phoneList nav button')
  await input.waitFor()
  assert.ok(await entries.count()>=100)
  assert.doesNotMatch(await p.locator('#aside').innerText(),/\p{Script=Han}|village\.|town\./u)
  for(const width of [1366,960]){
    await p.setViewportSize({width,height:Math.round(width*9/16)})
    await entries.first().hover()
    await p.waitForTimeout(250)
    assert.deepEqual(await entries.evaluateAll(rows=>rows.filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent)),[])
    await snap('directory-'+width)
  }
  await input.fill('missing.zzz')
  await p.locator('.phoneList [role=status]').waitFor()
  assert.equal(await entries.count(),0)
  for(const q of ['Lin Qiuping','林秋萍','FOREST RANGER','relief crew']){
    await input.fill(q)
    assert.equal(await entries.count(),1,q)
    assert.equal(await entries.first().getAttribute('data-do'),'life-town-dial-pine101')
  }
  await input.press('Tab')
  assert.equal(await entries.first().evaluate(el=>el===document.activeElement),true)
  await p.keyboard.press('Enter')
  await p.locator('[data-do=life-town-yes-pine101]').waitFor()
  const detail=await p.locator('#aside').innerText()
  assert.match(detail,/relief crew/)
  assert.doesNotMatch(detail,/\p{Script=Han}|village\.|town\./u)
  await snap('request')
  assert.deepEqual(errors,[])
  console.log('PASS English contacts, two widths, empty results, bilingual search, keyboard call and story')
}finally{await browser.close()}
