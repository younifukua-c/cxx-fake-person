// Standalone campaign. Probe reads only; every action uses a pointer or a key.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {playURL,outputFor} from './play-session.mjs'
import {campaignReady} from './gate-input.mjs'
import {groundPixel,survey} from './ground-input.mjs'
import {spiceSlots} from '../src/core/spice-layout.js'

const out=outputFor('action-bubbles')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const p=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||45000))
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:96})
const buttons=p.locator('#actionBubbles:visible button')
const over=async([x,y],id)=>{
  await p.mouse.move(x,y)
  const button=p.locator('#actionBubbles button[data-action="'+id+'"]')
  await button.waitFor({timeout:7000})
  await p.waitForTimeout(240)
  assert.equal(await button.locator('svg.actionGlyph').count(),1)
  assert.equal(await button.textContent(),'')
  assert.ok(await button.getAttribute('aria-label'))
  assert.equal(await button.getAttribute('title'),null)
  assert.ok(await button.evaluate(b=>b.offsetWidth===b.offsetHeight&&getComputedStyle(b).borderRadius==='50%'))
  return button
}
async function press(button){
  const rect=await button.boundingBox()
  assert.ok(rect)
  await p.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2,{steps:8})
  await p.waitForTimeout(290)
  assert.ok(await button.isVisible())
  assert.ok(await button.evaluate(b=>{
    const r=b.getBoundingClientRect()
    return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }),'Bubble moved or covered')
  await p.mouse.down()
  await p.mouse.up()
  console.log('selected',await p.evaluate(()=>[probe().walking,probe().active,document.querySelector('#toast').textContent]))
}
const still=()=>p.waitForFunction(()=>!probe().walking&&!probe().active&&!probe().turning)
async function frontDoor(zone){
  const aim=async point=>{
    await survey(p,'hall',point)
    await p.mouse.move(1,1)
    await p.waitForTimeout(300)
    return groundPixel(p,'hall',point)
  }
  if(await p.evaluate(()=>probe().front===1)){
    const [u,v]=await aim([1451,671])
    const close=await over([u,v],'closeDoor')
    assert.equal(await close.getAttribute('aria-label'),'关门')
    const box=await close.boundingBox()
    await p.mouse.move(u,(v+box.y+box.height)*.5)
    await p.waitForTimeout(430)
    assert.ok(await close.isVisible(),'Slow movement over the dots lost the door action')
    await press(close)
    await p.waitForFunction(()=>!probe().front&&!probe().turning)
    await still()
  }
  assert.equal(await p.evaluate(()=>probe().zone),zone)
  const knob=await aim([1420,735])
  // After manually pulling the door shut from the yard, the keeper is
  // standing in front of its right panel. Probe uncovered wood on the left.
  const wood=zone==='hall'?[[1455,704],[1455,730],[1485,715]]:[[1437,704],[1437,730]]
  for(const point of wood){
    await p.mouse.move(...await groundPixel(p,'hall',point))
    await p.waitForTimeout(340)
    assert.deepEqual(await buttons.allTextContents(),[],'A panel exposed a destination or object behind the door')
  }
  if(zone==='yard'){
    const x=await p.evaluate(()=>probe().x)
    await over(await groundPixel(p,'yard',[x,277]),'think')
    assert.deepEqual(await buttons.evaluateAll(nodes=>nodes.map(n=>n.ariaLabel)),['思考','我的状态'])
  }
  const button=await over(knob,'openDoor')
  assert.equal(await buttons.count(),1)
  assert.equal(await button.getAttribute('aria-label'),'开门')
  assert.equal(await p.evaluate(()=>probe().front),0)
  await shot('door-'+zone)
  if(zone==='yard')await press(button)
  else await p.mouse.click(...knob)
  await p.waitForFunction(zone=>probe().zone!==zone,zone)
  await still()
  assert.equal(await p.locator('#placeMenu').isVisible(),false)
  console.log('passed front door',zone,await p.evaluate(()=>[probe().zone,probe().x,probe().y]))
}
await p.route('**/src/vigil.js*',async route=>{
  const response=await route.fetch()
  const body=await response.text()
  await route.fulfill({response,body:body+'\n'+`
    window.probe=()=>{
      const {x,y,walking,active,height,zone}=world.player.person
      const light=props.fixtures?.find(f=>f.washroom&&f.zone==='hall'&&f.switchAt)
      return {x,y,zone,height,walking,active:!!active,on:light?.on,at:light?.switchAt,
        front:run.life.doors?.front??0,turning:!!world.player.person.doorAction,
        manual:run.life.switches?.[light?.id],held:run.life.pantry?.held??null,
        portions:run.life.pantry?.left??{},dish:run.life.supper?.seasonings??[]}
    }`})
})
try{
  await p.goto(playURL+'/?campaign=0&new=1&lang=zh-CN')
  await campaignReady(p)
  await p.waitForFunction(()=>!!probe().height)
  await p.waitForTimeout(550)
  const start=await p.evaluate(()=>probe())
  console.log('initial',start)
  const self=await groundPixel(p,'hall',[start.x,start.y-start.height*.55])
  await over(self,'think')
  assert.ok(await p.locator('#actionBubbles [data-action=nature]').isVisible())
  await shot('self')
  await p.mouse.move(1,1)
  await buttons.first().waitFor({state:'hidden'})
  const pin=p.locator('#places .placeMark[aria-controls=placeMenu]:visible').first()
  await pin.hover()
  await buttons.first().waitFor()
  assert.equal(await p.locator('#placeMenu').isVisible(),false)
  assert.deepEqual(await p.evaluate(()=>[probe().x,probe().y]),[start.x,start.y])
  await p.keyboard.press('Escape')
  await buttons.first().waitFor({state:'hidden'})
  await p.locator('#folio[data-page=pause]:visible').waitFor()
  await p.keyboard.press('Escape')
  await campaignReady(p)
  await p.locator('[data-speed="4"]').click()
  assert.ok(start.at,'No visible public washroom switch in the scene')
  for(const on of [start.on,!start.on]){
    const at=await groundPixel(p,'hall',start.at)
    const button=await over(at,on?'switchOff':'switchOn')
    assert.equal(await buttons.count(),1)
    assert.equal(await p.evaluate(()=>probe().on),on)
    await shot(on?'switch-off':'switch-on')
    await press(button)
    await p.waitForFunction(on=>probe().manual===!on&&probe().on===!on,on,{timeout:14000})
    await still()
    console.log('switched',!on)
  }

  await survey(p,'hall',[spiceSlots[1].x,spiceSlots[1].y])
  await p.mouse.move(1,1)
  await p.waitForTimeout(325)
  for(const {id,x,y} of spiceSlots){
    await over(await groundPixel(p,'hall',[x,y]),'spice-take-'+id)
    assert.equal(await buttons.count(),1)
    assert.equal(await p.evaluate(()=>probe().held),null)
    console.log('one jar',id)
  }
  const {x,y}=spiceSlots[1]
  const jar=await groundPixel(p,'hall',[x,y])
  await p.mouse.move(...jar)
  await p.mouse.wheel(0,-500)
  await buttons.first().waitFor({state:'hidden'})
  await p.waitForTimeout(400)
  const before=await p.evaluate(()=>probe())
  const button=await over(await groundPixel(p,'hall',[x,y]),'spice-take-pepper')
  await shot('pepper')
  await press(button)
  await p.waitForFunction(()=>probe().held==='pepper')
  await still()
  const after=await p.evaluate(()=>probe())
  assert.deepEqual(after.dish,before.dish)
  assert.deepEqual(after.portions,before.portions)
  assert.equal(await p.locator('#placeMenu').isVisible(),false)
  await survey(p,'hall',[x,y])
  const spot=await groundPixel(p,'hall',[x,y])
  await over(spot,'spice-return-pepper')
  await p.mouse.click(...spot)
  await p.waitForFunction(()=>!probe().held)
  assert.deepEqual(await p.evaluate(()=>probe().portions),before.portions)
  console.log('pepper taken and returned, pantry and dish unchanged')
  await still()
  await frontDoor('hall')
  await frontDoor('yard')
  assert.deepEqual(errors,[])
}catch(error){
  await shot('stopped')
  console.log(await p.evaluate(()=>[window.probe?.(),document.querySelector('#actionBubbles')?.outerHTML.slice(0,340)]))
  throw error
}finally{
  await browser.close()
}
