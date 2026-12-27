import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {playURL,outputFor} from './play-session.mjs'
import {campaignReady} from './gate-input.mjs'
import {W,H} from '../src/render/lens.js'
import {planPoint} from '../src/core/plan-angle.js'

const out=outputFor('plan-turn')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const page=await browser.newPage({viewport:{width:1440,height:810}})
page.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||45000))
const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:96})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const read=()=>page.evaluate(()=>window.walkView())
const dial=page.locator('#planCompass')
const turn=async (key,n)=>{
  if(key.length===1)await page.keyboard.press(key)
  else await dial.locator('[data-do=plan-'+key+']').click()
  await page.waitForFunction(a=>Math.abs((window.walkView().frame.angle??0)-a)<1e-7,n*Math.PI/4)
}
try{
  // Read the actual camera and the walker after input. No replacement
  // renderer, prescribed positions, switches or simulated destinations.
  await page.route('**/src/vigil.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:await response.text()+
      '\nwindow.walkView=()=>({frame:room.frame(),hero:[actor.person.x,actor.person.y],person:visit.focus.subject})'})
  })
  await page.goto(playURL+'/?campaign=0&new=1&lang=zh-CN')
  await campaignReady(page)
  await dial.waitFor()
  await turn('turnRight',1)
  await shot('eastward')
  await turn(']',2)
  await shot('side')
  const box=await page.locator('#stage').boundingBox()
  // At a quarter turn the old westward mark projects onto our own chest.
  const dest=[972,728]
  const [u,v]=planPoint((await read()).frame.hall,...dest)
  const x=box.x+u*box.width/W,y=box.y+v*box.height/H
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,y]),'stage')
  await page.mouse.click(x,y)
  await page.waitForFunction(([x,y])=>{
    const {hero}=window.walkView()
    return Math.hypot(hero[0]-x,hero[1]-y)<5
  },dest,{timeout:18000})
  await turn('turnRight',3)
  await turn(']',4)
  await shot('rear')
  await turn('[',3)
  await turn('north',0)
  await turn('turnLeft',-1)
  const resident=await page.waitForFunction(()=>{
    const el=document.querySelector('[data-person=dad]')
    if(!el||el.hidden)return
    const r=el.getBoundingClientRect(),x=r.x+r.width/2
    for(const t of [.34,.25,.45,.57]){
      const y=r.y+r.height*t
      if(document.elementFromPoint(x,y)?.id==='stage')return [x,y]
    }
  })
  await page.mouse.move(...await resident.jsonValue())
  const watch=page.locator('#actionBubbles[data-target="person:dad"] [data-action=watch]')
  await watch.waitFor({timeout:6000})
  await shot('father')
  await watch.click()
  await page.locator('body[data-orbit=true] #stage[data-sculpt]').waitFor()
  assert.equal((await read()).person,'dad')
  assert.equal(await dial.isVisible(),false)
  await page.keyboard.press('Escape')
  await dial.waitFor()
  assert.equal((await read()).frame.angle,-Math.PI/4)
  await page.keyboard.press('Home')
  await page.waitForFunction(()=>!window.walkView().frame.angle)
  await shot('return')
  assert.deepEqual(errors,[])
  console.log('PASS rotate, walk, reverse, north, watch father, return and reset')
}catch(error){
  console.error(errors,await read().catch(()=>null))
  await shot('failed').catch(()=>{})
  throw error
}finally{await browser.close()}
