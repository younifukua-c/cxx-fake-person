import {openPlace,choose,group,usePlace,waitWash} from './place-input.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/WorldDelivery'
await mkdir(out,{recursive:true})
const b=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const p=await b.newPage({viewport:{width:1440,height:810}})
p.setDefaultTimeout(19000)
const url='http://127.0.0.1:'+(process.env.PORT||2050)
const faults=[]
p.on('pageerror',e=>faults.push(e.message))
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
const snap=id=>p.screenshot({path:out+'/yard-'+id+'.jpg',quality:94})
const act=id=>p.locator('[data-do="life-'+id+'"]:visible').first().click()
const see=sel=>p.waitForSelector(sel)
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
await p.addInitScript(()=>{
  window.played=[]
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    if(!this.loop&&this.buffer?.duration>2)window.played.push(this.buffer.duration)
    return start.apply(this,args)
  }
})
try{
  await p.goto(url+'/?campaign=0&new=1')
  await see('[data-cue=bell]')
  await p.locator('[data-speed="4"]').click()
  await usePlace(p,'indoor')
  await see('.washProgress')
  await snap('inside')
  await waitWash(p)
  await p.waitForFunction(()=>window.played.length>=2)
  assert.equal((await state()).guest,'waiting')
  await usePlace(p,'indoor','wash')
  await waitWash(p)
  assert.equal((await state()).life.cues.filter(e=>e.type==='flush').length,1)
  await usePlace(p,'exit','yard')
  await see('body[data-zone=yard]')
  await p.waitForTimeout(1100)
  await p.keyboard.down('Shift')
  await p.mouse.move(574,545,{steps:6})
  await p.keyboard.up('Shift')
  await see('[data-site=shed]')
  await usePlace(p,'shed')
  await act('cancel')
  await usePlace(p,'shed')
  await see('.washProgress')
  await snap('outside')
  await see('[data-cue=flush]')
  await p.waitForFunction(()=>window.played.length>=3)
  await snap('flush')
  assert.equal((await state()).life.cues.filter(e=>e.type==='flush').length,2)
  await p.locator('.washProgress').waitFor({state:'hidden'})
  const leave=async()=>{
    await p.keyboard.press('Escape')
    await p.keyboard.press('Escape')
    await p.locator('#placeMenu').waitFor({state:'hidden'})
  }
  const initial=(await state()).stock
  const finish=async(id)=>{
    await choose(p,'work-'+id)
    await p.waitForFunction(id=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.chores?.[id],id)
    await snap(id)
  }
  await openPlace(p,'garden')
  await group(p)
  await finish('pick')
  await finish('water')
  await leave()
  await openPlace(p,'pen')
  await group(p)
  assert.equal(await p.locator('[data-do="life-choose-work-feed"]').getAttribute('aria-disabled'),'true')
  assert.equal((await state()).life.plan.chores.feed,undefined)
  await leave()
  await openPlace(p,'barn')
  await group(p)
  await finish('straw')
  await finish('wood')
  await leave()
  await openPlace(p,'pen')
  await group(p)
  await finish('feed')
  await finish('eggs')
  const after=(await state()).stock
  assert.equal(after.food,initial.food+2)
  assert.equal(after.water,initial.water-1)
  assert.equal(after.wood,initial.wood+1)
  await leave()
  await p.locator('[data-cue=bell]').dblclick()
  await see('#verbs')
  await p.keyboard.press('q')
  await see('[data-do=refuse]')
  assert.deepEqual(faults,[])
  console.log('PASS toilets before registration, cancellation, two audible flushes, harvest, watering, fodder, chopped wood, livestock, eggs and gate')
}catch(e){
  await snap('failed')
  console.log(faults,await p.evaluate(()=>window.played),(await p.locator('body').innerText()).slice(0,300))
  throw e
}finally{await b.close()}
