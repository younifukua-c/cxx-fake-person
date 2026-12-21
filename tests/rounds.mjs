import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
p.setDefaultTimeout(19000)
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const click=id=>p.locator('[data-do="'+id+'"]:visible').first().click()
const key=k=>p.keyboard.press(k)
const mode=v=>p.locator('body[data-view="'+v+'"]').waitFor()
const shot=async name=>{await p.waitForTimeout(460);await p.screenshot({path:'.work/rounds-'+name+'.jpg',quality:96})}
async function stopAt(location,x,y){
  await p.locator('[data-speed="4"]').click()
  await p.waitForFunction(([x,y])=>{
    const r=document.querySelector('[data-person=gu]').getBoundingClientRect()
    return Math.abs((r.x+r.width/2)*1672/1440-x)<3&&Math.abs(r.bottom*941/810-y)<3
  },[x,y])
  await p.locator('[data-speed="1"]').click()
  await p.waitForTimeout(450)
  await shot(location+'-floor')
  await p.mouse.click(x*1440/1672,(y-105)*810/941)
  await mode('patrol')
  await shot(location)
}
try{
  await mkdir('.work',{recursive:true})
  await p.goto('http://127.0.0.1:2050/?seed=0')
  await mode('room')
  await click('sign');await mode('insert');await key('Escape')
  await click('decide');await click('admit')
  await p.waitForSelector('body[data-admitted=true]')
  await stopAt('dining',767,424)
  await key('t');await click('ask-dinnerWait')
  assert.match(await p.locator('#line').textContent(),/小雨/)
  await key('Escape');await mode('room')
  await stopAt('hearth',482,525)
  await key('t');await click('ask-dinnerRecall')
  assert.match(await p.locator('#line').textContent(),/没去过餐桌/)
  await key('t');await click('notes')
  assert.match(await p.locator('#choices').textContent(),/小雨/)
  await key('Escape');await key('Escape');await mode('room')
  assert.equal(await p.locator('#cash').textContent(),'350')
  assert.deepEqual(errors,[])
  console.log('PASS same lodger, dining and hearth, checks on site, cross-room recollection, single payment')
}catch(e){await shot('error');throw e}finally{await browser.close()}
