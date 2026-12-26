import {chromium} from 'playwright-core'
import {storyRisk} from './story-risk.mjs'
import {standingPoint,feet} from '../src/core/room.js'
import {station} from '../src/core/furniture.js'
import ranger from '../src/stories/ranger.json' with {type:'json'}
import {W,H} from '../src/render/lens.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const output=process.env.INSPECTION_OUTPUT||'.work'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
await storyRisk(p)
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||19000))
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const click=id=>p.locator('[data-do="'+id+'"]:visible').first().click()
const key=k=>p.keyboard.press(k)
const mode=v=>p.locator('body[data-view="'+v+'"]').waitFor()
const shot=async name=>{await p.waitForTimeout(460);await p.screenshot({path:output+'/rounds-'+name+'.jpg',quality:96})}
async function stopAt(location){
  // The written waypoint may fall under a chair. Use the same walkable
  // aisle and floor projection as the resident, then click the actual coat.
  const job=ranger.afterAdmission.find(job=>job.location===location)
  const [x,y]=standingPoint(station(job).at)
  const foot=feet({x,y,zone:'hall'})
  await p.locator('[data-speed="4"]').click()
  await p.waitForFunction(([x,y])=>{
    const r=document.querySelector('[data-person=gu]').getBoundingClientRect()
    return Math.abs(r.x+r.width/2-x)<3&&Math.abs(r.bottom-y)<3
  },[x*1440/W,foot*810/H])
  await p.locator('[data-speed="1"]').click()
  await p.waitForTimeout(450)
  await shot(location+'-floor')
  // At the hearth a passer-by can obscure the lower half of the coat.
  await p.mouse.click((x+18)*1440/W,(foot-157)*810/H)
  await p.locator('#verbs strong').getByText('顾卫东').waitFor()
  await p.locator('#verbs [data-do=watch]').click()
  await p.waitForSelector('body[data-view=patrol][data-orbit=true]')
  await shot(location)
}
try{
  await mkdir(output,{recursive:true})
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
  await mode('room')
  await click('sign');await p.waitForSelector('body[data-view=room][data-gesture=write]');await key('Escape')
  await click('decide');await click('admit')
  await p.waitForSelector('body[data-admitted=true]')
  await stopAt('dining')
  await key('t');await click('ask-dinnerWait')
  assert.match(await p.locator('#line').textContent(),/小雨/)
  await key('Escape');await mode('room')
  await stopAt('hearth')
  await key('t');await click('ask-dinnerRecall')
  assert.match(await p.locator('#line').textContent(),/没去过餐桌/)
  await key('t');await click('notes')
  assert.match(await p.locator('#choices').textContent(),/小雨/)
  await key('Escape');await key('Escape');await mode('room')
  assert.equal(await p.locator('#cash').textContent(),'350')
  assert.deepEqual(errors,[])
  console.log('PASS same lodger, dining and hearth, checks on site, cross-room recollection, single payment')
}catch(e){await shot('error');throw e}finally{await browser.close()}
