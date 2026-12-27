import {campaignReady,walkToGate} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {usePlace,enterBarn} from './place-input.mjs'
import {survey} from './ground-input.mjs'

const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/InspectionFocus/live'
const viewport={width:1440,height:810}
const record=process.argv.includes('--record')
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport,...record?{recordVideo:{dir:output,size:viewport}}:{}})
const errors=[]
page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
page.on('request',r=>{
  if(/\/art\/(gu-barn|gu-washroom|gu-dinner|gu-hearth|gu|porch)\.webp$/.test(r.url()))errors.push(r.url())
})
// Read only. No injected actions, alternate seed probabilities or clock jumps.
await page.route('**/src/vigil.js*',async route=>{
  const r=await route.fetch()
  await route.fulfill({response:r,body:await r.text()+`
    window.observed=()=>{
      const p=visit.focus.person,a=actor.person,angle=orbit.live()?orbit.lens.frame().yaw:null
      return {view:visit.focus.view,angle,clock,minute:run?.minute,actor:[a.x,a.y,a.zone],task:p.task,
        id:p.id,heading:p.heading,zone:p.zone,arriving:p.arriving,x:p.x,y:p.y,focus:p.focus?.id,elapsed:p.elapsed,
        moving:p.walking,phase:p.phase,clues:[...p.memory.state.clues],traits:p.traits}
    }`})
})
page.setDefaultTimeout(52000)
const snapshot=()=>page.evaluate(()=>window.observed())
const shot=async name=>{
  await page.waitForTimeout(380)
  await page.screenshot({path:output+'/'+name+'.jpg',quality:96})
  console.log(name,JSON.stringify(await snapshot()))
}
const click=k=>page.locator('[data-do="'+k+'"]:visible').first().click()
const key=k=>page.keyboard.press(k)
const live=()=>page.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
const room=()=>page.waitForSelector('body[data-view=room]')
const go=q=>page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?'+q)
const samples=[]
async function fromHall(){
  await go('campaign=0&new=1')
  await campaignReady(page)
  const at=await survey(page,'hall',[765,232])
  await page.keyboard.down('Shift')
  await page.mouse.move(...at,{steps:4})
  await page.waitForTimeout(820)
  await page.keyboard.up('Shift')
  // Her sleeve can pass over the cup rack. Pick a visible part of her
  // head or apron and retry the live position if the rack opened.
  for(const h of [.65,.52,.24]){
    const point=await page.waitForFunction(h=>{
      const r=document.querySelector('[data-person=mom]')?.getBoundingClientRect()
      if(!r?.width)return
      const x=r.x+r.width/2,y=r.y+r.height*h
      if(document.elementFromPoint(x,y)?.id==='stage')return [x,y]
    },h,{timeout:6000})
    await page.mouse.move(...await point.jsonValue())
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    if(!await page.locator('[data-person=mom].show').count())continue
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(270)
    if((await snapshot()).id==='mom')break
    if(await page.locator('#placeMenu').isVisible())await key('Escape')
  }
  await page.locator('#verbs strong').getByText('母亲').waitFor({timeout:3000})
  await shot('daily')
  const before=await snapshot()
  await click('watch')
  await live()
  await shot('daily-close')
  const first=await snapshot()
  assert.equal(first.id,before.id)
  assert.ok(first.minute>before.minute&&first.elapsed>before.elapsed)
  assert.deepEqual(first.traits,before.traits)
  const covered=new Set()
  for(let frame=0;frame<135;frame++){
    const s=await snapshot()
    if(s.view==='room')break
    const pose=s.task+'-'+(s.moving?'walk':'still')
    if(!covered.has(pose)){
      covered.add(pose)
      await shot('daily-'+pose)
    }
    assert.equal(s.id,'mom')
    assert.deepEqual(s.actor,first.actor)
    if(s.elapsed-first.elapsed>12)break
    await page.waitForTimeout(112)
  }
  if((await snapshot()).view!=='room')await key('Escape')
  await room()
  await shot('daily-back')
  assert.deepEqual((await snapshot()).actor,first.actor)
}
async function kitchen(){
  await go('seed=0&inspect=mom')
  await live()
  await shot('kitchen')
  const start=await snapshot()
  assert.equal(start.id,'mom')
  for(let i=0;i<200;i++){
    const s=await snapshot()
    if(s.angle==null)break
    assert.deepEqual(s.actor,start.actor)
    assert.deepEqual(s.traits,start.traits)
    assert.deepEqual(s.clues,start.clues)
    assert.equal(s.focus,undefined)
    if(!samples.some(j=>j.task===s.task&&j.moving===s.moving))await shot('work-'+i)
    samples.push(s)
    if(s.elapsed-start.elapsed>19)break
    await page.waitForTimeout(110)
  }
  await writeFile(output+'/work.json',JSON.stringify(samples))
  assert.ok(samples.some(s=>s.moving))
  assert.ok(samples.some(s=>Math.abs(Math.cos(s.angle)-Math.cos(start.angle))>.42))
  assert.ok(samples.at(-1).clock>start.clock+2)
  if((await snapshot()).angle!=null)await key('Escape')
  await room()
  await shot('after-work')
}
async function manor(){
  await go('campaign=0&new=1')
  await walkToGate(page)
  await page.waitForSelector('#verbs:visible')
  await page.waitForTimeout(950)
  await shot('arrival')
  await key('e');await live()
  await shot('gate')
  const atGate=await snapshot()
  await page.mouse.move(250,300)
  await page.mouse.down()
  await page.mouse.move(998,300,{steps:16})
  await page.mouse.up()
  await page.waitForTimeout(220)
  const turned=await snapshot()
  assert.ok(Math.abs(turned.angle-atGate.angle-(turned.heading-atGate.heading))<.01)
  await page.mouse.click(712,124)
  await shot('portrait')
  await page.mouse.move(747,355);await page.mouse.wheel(0,-220)
  await shot('detail')
  assert.ok((await snapshot()).minute>atGate.minute)
  await key('Space')
  const paused=await snapshot()
  await page.waitForTimeout(590)
  assert.equal((await snapshot()).clock,paused.clock)
  await key('Escape');await key('Escape');await room()
  assert.deepEqual((await snapshot()).actor,atGate.actor)
  await shot('return')
  if(!process.argv.includes('--meeting'))return
  await click('sign')
  await page.waitForSelector('body[data-gesture=write]')
  await key('Escape');await key('q');await click('admit')
  await page.mouse.move(450,410);await page.mouse.wheel(0,650)
  await page.locator('[data-speed="4"]').click()
  await page.waitForFunction(()=>observed().zone==='hall'&&!observed().arriving)
  for(const site of ['barn','indoor']){
    if(site==='barn'){
      await enterBarn(page)
      await page.locator('[data-do=life-farm-patrol]').click()
    }else await usePlace(page,site,'patrol')
    await page.waitForSelector('body[data-view=patrol][data-orbit=true]')
    await shot(site)
    const s=await snapshot()
    assert.equal(s.zone,s.actor[2])
    assert.ok(Math.hypot(s.actor[0]-s.x,(s.actor[1]-s.y)*1.65)<250)
    await page.waitForTimeout(780)
    assert.ok((await snapshot()).minute>s.minute)
    await key('Escape');await room()
    await shot(site+'-after')
    await page.waitForFunction(()=>observed().zone==='hall'&&!observed().arriving,null,{timeout:85000})
  }
}
try{
  if(process.argv.includes('--hall'))await fromHall()
  else{
    if(!process.argv.includes('--manor'))await kitchen()
    if(!process.argv.includes('--kitchen'))await manor()
  }
  assert.deepEqual(errors,[])
  console.log('PASS live inspection',process.argv.slice(2).join(' '),samples.length? samples.length+' kitchen frames':'')
}catch(error){
  console.log(errors,await snapshot().catch(()=>null))
  await page.screenshot({path:output+'/failed.jpg',quality:96})
  throw error
}finally{
  await page.close()
  await browser.close()
  if(record)console.log(await page.video().path())
}
