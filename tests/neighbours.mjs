import {campaignReady,walkToGate} from './gate-input.mjs'
import {bedside,enterBarn,useFarm,usePlace} from './place-input.mjs'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/WorldDelivery'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
p.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
p.setDefaultTimeout(24000)
const snap=id=>p.screenshot({path:out+'/town-'+id+'.jpg',quality:94})
const act=key=>p.locator('[data-do="life-town-'+key+'"]:visible').first().click()
const estate=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
try{
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await campaignReady(p)
  await p.locator('[data-speed="4"]').click()
  await usePlace(p,'phone','directory')
  await p.waitForSelector('#phoneSearch')
  assert.ok(await p.locator('.phoneList nav button').count()>=100)
  await snap('list')
  await p.locator('#phoneSearch').fill('林秋萍')
  await act('dial-pine101')
  await act('yes-pine101')
  await snap('answer')
  const start=await estate()
  assert.equal(start.life.parcel,'pine101')
  assert.equal(await p.locator('[data-do=life-town-send]').count(),0)
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('body').getAttribute('data-zone'),'hall')
  await enterBarn(p)
  await useFarm(p,'parcel')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.sent)
  assert.equal((await estate()).stock.food,start.stock.food-1)
  await p.keyboard.press('Escape')
  await walkToGate(p)
  await p.waitForSelector('#verbs')
  await p.keyboard.press('q')
  await p.locator('[data-do=refuse]').click()
  await usePlace(p,'home')
  await p.waitForSelector('body[data-zone=hall]')
  await bedside(p)
  await p.locator('[data-cmd=sleep]').click()
  await p.waitForSelector('#folio[data-page=morning]')
  await p.keyboard.press('Escape')
  const before=(await estate()).stock.wood
  await enterBarn(p)
  await useFarm(p,'parcel')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.calls.pine101.status==='received')
  assert.equal((await estate()).stock.wood,before+1)
  await snap('received')
  assert.deepEqual(errors,[])
  console.log('PASS phone book, search, call, promise, barn, post, morning reply and gift')
}catch(e){await snap('fault');console.log(errors,(await p.locator('body').innerText()).slice(-340));throw e}
finally{await browser.close()}
