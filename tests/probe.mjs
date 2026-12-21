import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1366,height:768}})
const errors=[]
page.on('request',r=>{if(r.url().endsWith('.mp3'))errors.push(r.url())})
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const wait=ms=>page.waitForTimeout(ms)
const key=k=>page.keyboard.press(k)
const click=async name=>{
  await page.locator('[data-act="desk-'+name+'"]:visible').first().click({timeout:6000})
  await wait(240)
}
const ask=async name=>{await key('t');await click('smalltalk');await click('ask-'+name)}
const reply=()=>page.locator('#reply').textContent()
const pic=name=>page.screenshot({path:'.work/'+name+'.jpg',quality:93})
try {
  await mkdir('.work',{recursive:true})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/first-night.html')
  await wait(1250)
  const sizes=new Set()
  await page.mouse.click(599,199,{button:'right'})
  await page.locator('#reply').filter({hasText:/\S/}).waitFor()
  assert.equal(await page.locator('[data-act=replay]').count(),0)
  for(let i=0;i<6;i++){
    const frame=await page.screenshot({clip:{x:547,y:135,width:100,height:140}})
    sizes.add(frame.length)
    await wait(105)
  }
  assert.ok(sizes.size>=4)
  await page.keyboard.down('s');await wait(1760);await page.keyboard.up('s')
  assert.match(await reply(),/回来吗/)
  await key('r')
  for(let i=0;i<4;i++)await ask('family')
  assert.match(await reply(),/问过/)
  await pic('irritated')
  await key('e');await click('ask-deny');await wait(1200)
  await ask('family')
  assert.match(await reply(),/女儿/)
  assert.equal(await page.locator('[data-act="desk-ask-contact"]').count(),0)
  await page.mouse.click(503,542)
  await wait(450)
  assert.ok(await page.locator('[data-act="desk-ask-contact"]:visible').count())
  await pic('reverse')
  await click('ask-contact')
  await wait(1450)
  assert.match(await reply(),/这就是我女儿/)
  await key('Escape')
  await key('e');await click('ask-deny');await wait(1050)
  await key('e');await click('ask-deny');await wait(2100)
  await key('e')
  await page.locator('.objective').waitFor()
  await key('b')
  assert.equal(await page.locator('.warn').count(),1)
  await key('Escape')
  await key('e')
  await page.locator('[data-near="true"]').waitFor({timeout:45000})
  await key('e');await wait(4650)
  assert.ok((await page.locator('#beats').textContent()).includes('　'))
  await key('e');await wait(900);await pic('home')
  await key('e')
  await page.getByText('一家人的早晨').waitFor()
  assert.deepEqual(errors,[])
  console.log('Motion, distance, repeated questions, reverse clue order, rejection and safe reunion passed')
}catch(e){
  console.log(errors.slice(0,4),await page.locator('body').innerText().then(t=>t.slice(0,160)));await pic('probe-error');throw e
}finally{await browser.close()}
