import {chromium} from 'playwright-core'
import {storyRisk} from './story-risk.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio/inspection'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:810}})
  await storyRisk(page)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const drag=async x=>{
    await page.mouse.move(320,410)
    await page.mouse.down()
    await page.mouse.move(320+x,410,{steps:5})
    await page.mouse.up()
  }
  const shot=async name=>{
    await page.waitForTimeout(350)
    await page.screenshot({path:out+'/grip-13-'+name+'.jpg',quality:96})
  }
  for(const [seed,kind,x] of [[11,'six',1002],[1,'ordinary',1002],[48,'crooked',1002],[15,'reversed',859]]){
    await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed='+seed+'&inspect=gu&demo=phone')
    await page.waitForSelector('body[data-orbit=true][data-gesture=phone] #stage[data-sculpt=MH_GuWeidong]')
    await page.waitForTimeout(6050)
    await shot(kind)
    await page.mouse.move(x,425)
    await page.mouse.wheel(0,-410)
    await shot(kind+'-thumb')
    await page.keyboard.press('r')
    await drag(237);await shot(kind+'-side')
    await page.locator('[data-do="lower"]:visible').first().click()
    await page.waitForTimeout(2500)
    await page.keyboard.press('r')
    await page.mouse.move(720,440)
    await page.mouse.wheel(0,800)
    await shot(kind+'-standing')
    await page.keyboard.press('Escape')
    await page.waitForSelector('body[data-view=room]')
  }
  assert.deepEqual(errors,[])
  console.log('PASS four single-night previews, zoom, side, retract and return')
}finally{await browser.close()}
