import {campaignReady} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {openPlace,choose,enterBarn,useFarm,usePlace,waitWash} from './place-input.mjs'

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
const menuMarks=p.locator('.placeMark[aria-controls=placeMenu]:visible')
const shown=()=>menuMarks.evaluateAll(nodes=>nodes.map(n=>n.dataset.site||n.dataset.item))
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const turn=async(x,y)=>{
  await p.keyboard.down('Shift')
  await p.mouse.move(x,y,{steps:6})
  await p.keyboard.up('Shift')
  await p.waitForTimeout(750)
}
const menu=p.locator('#placeMenu')
const markerStyle=mark=>mark.evaluate(async el=>{
  const glyph=el.querySelector('svg'),dot=getComputedStyle(el,'::before')
  const moving=getComputedStyle(glyph).animationName!=='none'
  await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished))
  return {width:el.offsetWidth,ink:dot.backgroundColor,scale:Number(dot.scale),
    glyph:Number(getComputedStyle(glyph).opacity),moving}
})
try{
  await p.goto(url)
  await campaignReady(p)
  await p.waitForTimeout(640)
  await snap('first')
  assert.equal(await p.locator('#places').innerText(),'')
  assert.equal(await p.locator('[data-do=life-farm-wood]').isVisible(),false)
  assert.ok(!(await shown()).includes('shed'))
  assert.ok(!await menu.isVisible())
  const first=menuMarks.first()
  const idle=await markerStyle(first)
  assert.equal(idle.ink,'rgb(0, 0, 0)')
  assert.equal(idle.glyph,0)
  assert.ok(idle.width>=27&&idle.width*idle.scale<=11)
  await first.hover()
  const hover=await markerStyle(first)
  assert.equal(hover.width,idle.width)
  assert.equal(hover.glyph,1)
  assert.equal(hover.scale,1)
  assert.equal(hover.moving,true)
  assert.ok(!await menu.isVisible())
  await first.click()
  await menu.waitFor()
  await p.mouse.move(1,1)
  assert.equal((await markerStyle(first)).glyph,0)
  assert.ok(await menu.isVisible())
  assert.ok(await menu.locator('.placeRows button svg').count()>0)
  assert.equal(await menu.innerText(),'')
  assert.ok(await menu.locator('button').evaluateAll(nodes=>nodes.every(b=>
    !!b.ariaLabel&&!b.title&&b.offsetWidth===b.offsetHeight&&getComputedStyle(b).borderRadius==='50%')))
  await snap('icon')
  await p.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  await p.emulateMedia({reducedMotion:'reduce'})
  await first.hover()
  const reduced=await markerStyle(first)
  assert.equal(reduced.glyph,1)
  assert.equal(reduced.moving,false)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await turn(220,233)
  const looking=await shown()
  await snap('left')
  await turn(1035,527)
  assert.notDeepEqual(await shown(),looking)
  await p.locator('[data-speed="4"]').click()
  await openPlace(p,'indoor')
  await snap('toilet')
  assert.deepEqual(await menu.locator('.placeRows button:has(svg.actionGlyph)').evaluateAll(nodes=>nodes.map(n=>n.dataset.do)),
    ['life-choose-use'])
  await p.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  for(const [id,modes] of [['bathTub',['rinse','hair','bathe','full']],['shampoo',['hair','full']],['gel',['bathe','full']]]){
    await openPlace(p,id)
    assert.deepEqual(await menu.locator('.placeRows button').evaluateAll(nodes=>nodes.map(n=>n.dataset.do)),
      modes.map(mode=>'life-choose-care-'+mode))
    await p.keyboard.press('Escape')
    await menu.waitFor({state:'hidden'})
  }
  await openPlace(p,'bathVanity')
  await snap('wash')
  assert.deepEqual(await menu.locator('.placeRows button:has(svg.actionGlyph)').evaluateAll(nodes=>nodes.map(n=>n.dataset.do)),
    ['life-choose-wash','life-choose-mirror'])
  assert.equal(await p.locator('.washProgress,.washWait').count(),0)
  await choose(p,'wash')
  await waitWash(p)
  assert.equal((await saved()).life.cues.filter(c=>c.type==='flush').length,0)
  const before=(await saved()).stock
  await enterBarn(p)
  assert.equal(await menu.isVisible(),false)
  await snap('barn')
  await useFarm(p,'stores')
  for(const page of ['warehouse','plots'])
    await p.waitForSelector('#aside [data-do=life-open-'+page+']:visible')
  assert.equal(await p.locator('#aside [data-do=life-open-jobs]').count(),0)
  await snap('stores')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#aside',{state:'hidden'})
  assert.equal((await saved()).stock.wood,before.wood)
  await useFarm(p,'wood')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.chores?.wood)
  assert.equal((await saved()).stock.wood,before.wood+1)
  await p.locator('#toast').waitFor({state:'hidden'})
  await useFarm(p,'wood')
  await p.locator('#toast').waitFor({state:'visible'})
  assert.equal((await saved()).stock.wood,before.wood+1)
  await snap('done')
  await usePlace(p,'home')
  await p.waitForTimeout(900)
  await snap('outside')
  await p.setViewportSize({width:800,height:450})
  await p.goto(url+'&lang=en-US')
  await campaignReady(p)
  assert.equal(await p.locator('#sounds [data-cue=bell]').count(),0)
  await openPlace(p,'phone')
  await snap('small')
  const rect=await menu.boundingBox()
  assert.ok(rect.x>0&&rect.y>0&&rect.x+rect.width<800&&rect.y+rect.height<450)
  assert.equal(await menu.locator('.placeRows button').count(),2)
  assert.equal(await menu.innerText(),'')
  assert.match(await menu.locator('[data-do=life-choose-use]').getAttribute('aria-label'),/family/)
  assert.deepEqual(faults,[])
  console.log('PASS sight, turning, icons, approach, hygiene, barn ledger, one wood collection, returning home and English at small size')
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
