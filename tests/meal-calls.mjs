import {walkToGate} from './gate-input.mjs'
import {bedside,usePlace} from './place-input.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/MealInvites'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const page=await browser.newPage({viewport:{width:1520,height:855}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(45000)
const see=sel=>page.locator(sel).first().waitFor()
const key=k=>page.keyboard.press(k)
const click=sel=>page.locator(sel).first().click()
const speed=n=>click('[data-speed="'+n+'"]')
const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:94})
const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const served=page.locator('#sounds button[data-cue=meal]')
async function hear(pattern,name){
  const label=page.locator('#sounds [data-cue] span').filter({hasText:pattern}).first()
  await label.or(served).first().waitFor({timeout:105000})
  if(!await label.isVisible())return false
  await speed(1)
  console.log(name,await label.innerText())
  await shot(name)
  return true
}
try{
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=2&new=1')
  await walkToGate(page,{run:true})
  await see('#verbs')
  await click('[data-do=sign]')
  await see('body[data-gesture=write]')
  await key('Escape')
  await key('q')
  await click('[data-do=admit]')
  await usePlace(page,'home')
  await see('body[data-admitted=true][data-zone=hall]')
  await bedside(page)
  await click('[data-cmd=sleep]')
  await see('#folio[data-page=morning]')
  await key('Escape')
  await key('r')
  await speed(4)
  assert.ok(await hear(/快好了|别跑远|快出锅/,'soon'))
  assert.equal(await served.count(),0)
  // A resident may still be walking or occupied when the pot is ready.
  // Compare the actual request, reply and invitation to the saved meal.
  const asked=await hear(/帮我|你去喊/,'ask')
  const accepted=asked&&await hear(/我来叫|我去喊/,'ack')
  await served.waitFor()
  const text=await served.innerText()
  const relayed=/厨房那边|快回来吃/.test(text)
  await shot(relayed?'relay':'direct')
  await served.click()
  await page.locator('#work span',{hasText:'吃饭'}).waitFor()
  const meal=(await read()).life.plan.meals[0]
  const {helper,ready}=meal.calls
  assert.equal(asked,!!helper)
  assert.equal(accepted,!!helper?.accepted)
  assert.ok(ready.heard.includes('zhou'))
  assert.equal(ready.at,meal.ready)
  assert.equal(relayed,ready.from!==meal.cook)
  if(relayed){
    assert.ok(accepted&&!helper.cancelled)
    assert.equal(helper.id,ready.from)
  }else{
    assert.match(text,/好了，来吃|开饭喽|菜齐了/)
  }
  assert.equal(meal.cook,meal.lift.who)
  assert.ok(meal.ate.includes('zhou'))
  assert.deepEqual(errors,[])
  console.log('PASS cook, caller, serving and player joined',meal.cook,ready.from,text)
}catch(e){
  await shot('calls-failed')
  console.log(errors,(await read())?.life?.plan?.meals?.[0])
  throw e
}finally{await browser.close()}
