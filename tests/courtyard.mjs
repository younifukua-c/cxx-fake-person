import {campaignReady,walkToGate} from './gate-input.mjs'
import {enterBarn,useFarm,usePlace,openPlace,waitWash} from './place-input.mjs'
import {kernels} from '../src/core/livestock.js'
import {monitorRoom} from './room-audio.mjs'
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
await p.addInitScript(monitorRoom,false)
try{
  await p.goto(url+'/?campaign=0&new=1')
  await campaignReady(p)
  await p.locator('[data-speed="4"]').click()
  await usePlace(p,'indoor')
  await see('.washProgress')
  await snap('inside')
  await waitWash(p)
  await p.waitForFunction(()=>window.played.filter(a=>a.name==='flush').length===1)
  assert.equal((await state()).guest,'waiting')
  await usePlace(p,'bathVanity','wash')
  await waitWash(p)
  assert.ok(await p.evaluate(()=>window.played.some(a=>a.name==='tap')))
  assert.equal((await state()).life.cues.filter(e=>e.type==='flush').length,1)
  await usePlace(p,'exit','yard')
  await see('body[data-zone=yard]')
  await p.waitForTimeout(1100)
  await p.keyboard.down('Shift')
  await p.mouse.move(574,545,{steps:6})
  await p.keyboard.up('Shift')
  // The unmarked door now brings us to the threshold before offering a
  // choice. Dismiss there. Once inside, there is no longer a queue to quit.
  await openPlace(p,'shed')
  await act('dismiss')
  await p.locator('#placeMenu').waitFor({state:'hidden'})
  assert.equal((await state()).life.plan.using?.id==='zhou',false)
  assert.equal((await state()).life.plan.queue.includes('zhou'),false)
  assert.equal(await p.evaluate(()=>window.played.filter(a=>a.name==='flush').length),1)
  await usePlace(p,'shed')
  await see('.washProgress')
  await snap('outside')
  await see('[data-cue=flush]')
  await see('[data-sound=flush] .foley .tool')
  await p.waitForFunction(()=>window.played.filter(a=>a.name==='flush').length===2)
  await snap('flush')
  assert.equal((await state()).life.cues.filter(e=>e.type==='flush').length,2)
  await p.locator('.washProgress').waitFor({state:'hidden'})
  const initial=(await state()).stock
  const finish=async(id)=>{
    await useFarm(p,id==='feed'?'manger':id)
    await p.waitForFunction(id=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.chores?.[id],id,{timeout:45000})
    await snap(id)
  }
  await usePlace(p,'garden','tend')
  await p.waitForSelector('#garden canvas')
  const swipe=async (x,y,dx,dy)=>{
    await p.mouse.move(x,y);await p.mouse.down()
    await p.mouse.move(x+dx,y+dy,{steps:5});await p.mouse.up()
  }
  await swipe(455,167,75,2)
  await p.mouse.click(767,755)
  await swipe(420,346,0,45)
  assert.equal((await state()).life.garden.harvest,1)
  assert.equal((await state()).life.garden.water,3)
  await snap('water')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#garden',{state:'hidden'})
  await useFarm(p,'manger')
  await p.locator('#toast',{hasText:'干草'}).waitFor({timeout:45000})
  assert.equal((await state()).life.plan.chores?.feed,undefined)
  await enterBarn(p)
  await finish('wood')
  await finish('straw')
  assert.equal((await state()).life.livestock.held,'hay')
  await finish('feed')
  assert.equal((await state()).life.livestock.held,null)
  await enterBarn(p)
  await finish('grain')
  assert.equal((await state()).life.livestock.held,'grain')
  await finish('scatter')
  assert.equal((await state()).life.livestock.held,null)
  await p.waitForFunction(first=>{
    const {grainTime}=JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.livestock
    return grainTime===null||grainTime>=first
  },kernels.at(-1).time)
  await finish('eggs')
  const after=(await state()).stock
  assert.equal(after.food,initial.food+2)
  assert.equal(after.water,initial.water-1)
  assert.equal(after.wood,initial.wood+1)
  await walkToGate(p)
  await see('#verbs')
  await p.keyboard.press('q')
  await see('[data-do=refuse]')
  assert.deepEqual(faults,[])
  console.log('PASS toilets before registration, cancellation, two audible flushes, harvest, watering, chopped wood, hay, grain, pecking, eggs and gate')
}catch(e){
  await snap('failed')
  console.log(faults,await p.evaluate(()=>window.played),(await p.locator('body').innerText()).slice(0,300))
  throw e
}finally{await b.close()}
