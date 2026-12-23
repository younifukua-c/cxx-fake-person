import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {openPlace,group,choose,clickArt,waitWash} from './place-input.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/NearbyUI'
await mkdir(out,{recursive:true})
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const viewport={width:1440,height:810},record=process.argv.includes('--record')
const p=await b.newPage({viewport,...(record?{recordVideo:{dir:out,size:viewport}}:{})})
const faults=[]
p.on('pageerror',e=>{console.log(e.stack);faults.push(e.message)})
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
p.setDefaultTimeout(12500)
const url='http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1'
const snap=async id=>{
  await p.screenshot({path:out+'/near-'+id+'.jpg',quality:94})
  if(record)await p.waitForTimeout(1150)
}
const shown=()=>p.locator('.placeMark:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.site||n.dataset.item))
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const turn=async(x,y)=>{
  await p.keyboard.down('Shift')
  await p.mouse.move(x,y,{steps:6})
  await p.keyboard.up('Shift')
  await p.waitForTimeout(750)
}
const menu=p.locator('#placeMenu')
try{
  await p.goto(url)
  await p.waitForSelector('[data-cue=bell]')
  await p.waitForTimeout(640)
  await snap('first')
  assert.equal(await p.locator('#places').innerText(),'')
  assert.ok(!(await shown()).includes('barn'))
  assert.ok(!(await shown()).includes('shed'))
  assert.ok(!await menu.isVisible())
  await p.locator('.placeMark:visible').first().click()
  await menu.waitFor()
  assert.ok(await menu.locator('.placeRows button svg').count()>0)
  assert.ok((await menu.locator('.placeRows button span').first().innerText()).length>0)
  await snap('icon')
  await p.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  await turn(220,233)
  const looking=await shown()
  await snap('left')
  await turn(1035,527)
  assert.notDeepEqual(await shown(),looking)
  await p.locator('[data-speed="4"]').click()
  await openPlace(p,'indoor')
  await snap('wash')
  assert.equal(await menu.locator('.placeRows button svg').count(),2)
  assert.equal(await p.locator('.washProgress,.washWait').count(),0)
  await choose(p,'wash')
  await waitWash(p)
  assert.equal((await saved()).life.cues.filter(c=>c.type==='flush').length,0)
  const before=(await saved()).stock
  await clickArt(p,'barn')
  await menu.waitFor()
  await snap('barn')
  assert.equal(await menu.locator('.placeRows button').count(),2)
  assert.equal(await menu.locator('[data-do="life-choose-work-wood"]').count(),0)
  await group(p)
  await snap('chores')
  await p.keyboard.press('Escape')
  await group(p,'manage')
  if(record)await p.waitForTimeout(950)
  await menu.locator('[data-do=life-up]').click()
  await group(p)
  assert.equal((await saved()).stock.wood,before.wood)
  await choose(p,'work-wood')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.chores?.wood)
  assert.equal((await saved()).stock.wood,before.wood+1)
  await menu.locator('[data-do=life-choose-work-wood][disabled]').waitFor()
  await snap('done')
  await p.mouse.click(895,502)
  await menu.waitFor({state:'hidden'})
  await p.waitForTimeout(900)
  await snap('outside')
  await p.setViewportSize({width:800,height:450})
  await p.goto(url+'&lang=en-US')
  await p.waitForSelector('[data-cue=bell]')
  assert.match(await p.locator('[data-cue=bell]').innerText(),/Who could it be/)
  await openPlace(p,'phone')
  await snap('small')
  const rect=await menu.boundingBox()
  assert.ok(rect.x>0&&rect.y>0&&rect.x+rect.width<800&&rect.y+rect.height<450)
  assert.equal(await menu.locator('.placeRows button').count(),2)
  assert.match(await menu.innerText(),/family/)
  assert.deepEqual(faults,[])
  console.log('PASS sight, turning, icons, approach, hygiene, 2 levels, back, one charge, leaving and English at small size')
}catch(e){
  await snap('failed')
  console.log(await shown(),(await p.locator('body').innerText()).slice(0,390))
  throw e
}finally{
  try{
    if(record){
      const clip=p.video()
      await p.context().close()
      await clip.saveAs(out+'/place-menu.webm')
    }
  }finally{await b.close()}
}
