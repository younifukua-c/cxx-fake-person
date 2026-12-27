// Drive only the public campaign and its projected controls. Keep the
// fixed TV as a reference so following the player cannot hide anchor drift.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {playURL,outputFor} from './play-session.mjs'
import {groundPixel} from './ground-input.mjs'
import {usePlace} from './place-input.mjs'
import {W,H} from '../src/render/lens.js'
import {television} from '../src/core/estate-layout.js'

const out=outputFor('plan-camera')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1200,height:720}})
page.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||45000))
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
const snap=name=>page.screenshot({path:out+'/plan-'+name+'.jpg',quality:94})
const visible=id=>page.locator('[data-cmd="'+id+'"]:visible').last()
const tv='#props [data-appliance=tv]'
async function ready(){
  await page.locator('body[data-view=room] #stage[data-world=estate]').waitFor()
  await page.locator('#opening:visible,#cover:visible,.estateLoading:visible').first().waitFor({state:'hidden'})
  assert.equal(await page.locator('body').getAttribute('data-eyes'),null)
  await page.waitForFunction(selector=>document.querySelector(selector)?.style.getPropertyValue('--size')==='1.56',tv)
}
async function projection(){
  return page.locator(tv).evaluate(el=>({
    u:parseFloat(el.style.left)/100,v:parseFloat(el.style.top)/100,k:Number(el.style.getPropertyValue('--size'))
  }))
}
async function anchored(zone,x,y){
  const box=await page.locator('#stage').boundingBox()
  const px=Math.round(box.x+box.width*x),py=Math.round(box.y+box.height*y)
  await page.mouse.move(px,py)
  const before=await projection()
  assert.equal(before.k,1.56)
  const u=(px-box.x)/box.width,v=(py-box.y)/box.height
  for(const [wheel,zoom] of [[-245,before.k*Math.exp(.00196*245)],[-1100,5],[1100,1.56]]){
    await page.mouse.wheel(0,wheel)
    await page.waitForFunction(([sel,k])=>Math.abs(Number(document.querySelector(sel).style.getPropertyValue('--size'))-k)<.001,[tv,zoom])
    const after=await projection(),ratio=after.k/before.k
    const drift=Math.hypot((after.u-u-(before.u-u)*ratio)*box.width,(after.v-v-(before.v-v)*ratio)*box.height)
    console.log(zone,px,py,after.k,'drift',drift)
    assert.ok(drift<1.5,'Wheel moved its target by '+drift+' CSS pixels')
  }
}
try{
  await page.goto(playURL+'/')
  await visible('settings').click()
  assert.equal(await page.locator('[data-look-speed]:visible').count(),0)
  await visible('back').click()
  await visible('new').click()
  console.log('Starting a new campaign from the title screen')
  await ready()
  page.setDefaultTimeout(45000)
  await snap('start')
  await anchored('hall',.76,.31)
  await anchored('hall',.5,.5)
  // The porch hotspot includes the whole threshold. Pick open ground
  // west of the starting spot, then test the door separately.
  const destination=[910,680]
  const [x,y]=await groundPixel(page,'hall',destination)
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,y]),'stage')
  await page.mouse.click(x,y)
  await page.waitForFunction(({tv,W,H,screen,destination})=>{
    const player=document.querySelector('[data-person=zhou]'),ref=document.querySelector(tv)
    const k=Number(ref.style.getPropertyValue('--size'))
    const distance=(axis,size)=>(parseFloat(player.style[axis])-parseFloat(ref.style[axis]))*size/(100*k)
    return Math.hypot(screen[0]+distance('left',W)-destination[0],screen[1]+distance('top',H)-destination[1])<5
  },{tv,W,H,screen:television.screen,destination},{timeout:35000})
  await snap('walk')
  await usePlace(page,'exit')
  await page.keyboard.press('Home')
  await page.waitForFunction(sel=>document.querySelector(sel)?.style.getPropertyValue('--size')==='1.56',tv)
  await snap('yard')
  await anchored('yard',.21,.68)
  page.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||45000))
  await page.reload()
  await visible('continue').click()
  await ready()
  await page.locator('body[data-zone=yard]').waitFor()
  await snap('resume')
  // Turning sensitivity only applies to the opt-in diagnostic camera.
  await page.goto(playURL+'/?view=eyes')
  await visible('settings').click()
  await page.locator('[data-look-speed]:visible').waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS default plan, ground movement, threshold, cursor-relative wheel and resume')
}catch(e){
  console.error(e,errors)
  await page.screenshot({path:out+'/plan-failure.jpg',timeout:10000}).catch(()=>{})
  throw e
}finally{await browser.close()}
