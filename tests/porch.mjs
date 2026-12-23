import {chromium} from 'playwright-core'
import {unexpectedRecording} from './room-audio.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const output=process.env.INSPECTION_OUTPUT||'.work'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1672,height:941}})
  const faults=[]
  page.on('pageerror',e=>{faults.push(e.message);console.error(e.message)})
  page.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
  page.on('request',r=>{
    if(unexpectedRecording(r)||/\/src\/(sound|story|traveler)\.js/.test(r.url()))faults.push(r.url())
  })
  await mkdir(output,{recursive:true})
  const shot=async name=>page.screenshot({path:output+'/porch-'+name+'.jpg',quality:96})
  const wait=ms=>page.waitForTimeout(ms)
  const press=k=>page.keyboard.press(k)
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
  await page.waitForSelector('body[data-view=room]',{timeout:10000})
  await wait(960)
  await shot('room')
  const box=async id=>page.locator('[data-person="'+id+'"]').boundingBox()
  const guest=await box('gu'),player=await box('zhou')
  assert.ok(guest.x>1440&&guest.y+guest.height>775)
  assert.ok(player.x<guest.x&&player.y+player.height>750)
  await page.mouse.move(1540,730)
  await page.mouse.wheel(0,-530)
  await wait(460)
  await shot('zoom')
  await press('r')
  await page.mouse.click(1516,640)
  await wait(720)
  await shot('listen')
  await press('e')
  await page.locator('body[data-view=close][data-orbit=true]').waitFor()
  await wait(550)
  await shot('portrait')
  await press('Escape')
  await page.mouse.click(1461,722)
  await page.locator('body[data-view=room][data-gesture=write]').waitFor({timeout:8000})
  await press('Escape')
  await page.getByText('青溪镇临时通行证').waitFor()
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=1&lang=en-US')
  await page.waitForSelector('html[lang="en-US"] body[data-view=room]')
  await page.getByText('Inspect',{exact:true}).waitFor()
  await press('t')
  await page.locator('[data-do="ask-work"]').click()
  assert.match(await page.locator('#line').textContent(),/forest ranger/)
  await shot('english')
  assert.deepEqual(faults,[])
  console.log('PASS outdoor check-in, zoom, conversation, portrait and signature without voice assets')
}finally{await browser.close()}
