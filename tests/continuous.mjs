import {campaignReady,walkToGate} from './gate-input.mjs'
import {usePlace,openPlace,choose,waitWash,enterBarn} from './place-input.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/WorldDelivery'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const viewport={width:1440,height:810},record=process.argv.includes('--record')
const p=await browser.newPage({viewport,...(record?{recordVideo:{dir:out,size:viewport}}:{})})
const snap=id=>p.screenshot({path:out+'/continuous-'+id+'.jpg',quality:94})
const faults=[]
p.on('pageerror',e=>{console.log(e.stack);faults.push(e.message)})
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||18000))
try{
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await campaignReady(p)
  await p.mouse.move(600,520)

  await p.waitForTimeout(450)
  await snap('wide')
  assert.equal(await p.locator('#places').innerText(),'')
  assert.ok(!await p.locator('#places [data-site=shed]').isVisible())
  await openPlace(p,'shed')
  await choose(p)
  await p.waitForSelector('.washWait,.washProgress')
  await p.waitForSelector('body[data-zone=yard]')
  await snap('steps')
  assert.equal(await p.locator('#blend').evaluate(e=>e.getAnimations().length),0)
  await p.waitForSelector('.washProgress')
  await snap('shed')
  await waitWash(p)
  await openPlace(p,'indoor')
  await choose(p)
  await p.waitForSelector('body[data-zone=hall]')
  await waitWash(p)
  await p.mouse.move(406,321)
  await p.mouse.wheel(0,-250)
  await p.waitForTimeout(340)
  await walkToGate(p,{run:true})
  await p.waitForSelector('body[data-zone=yard]')
  await snap('walking')
  await p.waitForSelector('#verbs')
  await p.waitForTimeout(700)
  await snap('gate')
  await p.locator('[data-do=sign]').click()
  await p.waitForSelector('body[data-gesture=write]')
  await p.keyboard.press('Escape')
  await p.keyboard.press('q')
  await p.locator('[data-do=admit]').click()
  await p.mouse.move(450,410)
  await p.mouse.wheel(0,650)
  await p.waitForTimeout(1500)
  await snap('passage')
  await p.keyboard.press('q')
  await p.waitForTimeout(400)
  assert.equal(await p.locator('body').getAttribute('data-view'),'room')
  assert.equal(await p.locator('#action [data-do=decide]').count(),0)
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).activities.gu.zone==='hall',null,{timeout:45000})
  assert.equal(await p.locator('body').getAttribute('data-zone'),'yard','Admission must not walk the keeper home')
  await usePlace(p,'home')
  await p.waitForSelector('body[data-zone=hall]')
  // Turn at the counter to watch the guest cross the threshold.
  if(record){
    await p.mouse.move(592,213)
    await p.mouse.wheel(0,-218)
    await p.keyboard.down('Shift')
    for(let i=0;i<23;i++){
      await p.mouse.move(885-i*2,498-i)
      await p.waitForTimeout(120)
    }
    await p.keyboard.up('Shift')
  }
  if(record){
    await p.keyboard.down('Shift')
    await p.mouse.move(485,312,{steps:14})
    await p.keyboard.up('Shift')
    await p.waitForTimeout(3550)
  }
  await snap('returned')
  if(!record){
    await p.click('[data-speed="4"]')
    await enterBarn(p)
    const patrol=p.locator('[data-do=life-farm-patrol]')
    await patrol.waitFor({state:'visible'})
    assert.match(await patrol.getAttribute('title'),/21:36/)
    await openPlace(p,'garden')
    assert.ok(await p.locator('[data-do=life-choose-tend]').isVisible())
    assert.equal(await p.locator('[data-do=life-choose-patrol]').count(),0)
    assert.equal(await p.locator('#garden canvas').count(),0)
    await p.keyboard.press('Escape')
    assert.equal(await p.locator('body').getAttribute('data-view'),'room')
  }
  assert.deepEqual(faults,[])
  console.log('PASS uninterrupted lodge to courtyard and back, direct room selection and run to gate')
}catch(e){await snap('fault');throw e}finally{
  try{
    if(record){
      const clip=p.video()
      await p.context().close()
      await clip.saveAs(out+'/from-door.webm')
    }
  }finally{await browser.close()}
}
