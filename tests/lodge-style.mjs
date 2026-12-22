import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

await mkdir('.work',{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1672,height:941}})
p.setDefaultTimeout(21000)
const click=id=>p.locator('[data-cmd="'+id+'"]:visible').last().click()
const snap=name=>p.screenshot({path:'.work/style-'+name+'.jpg',quality:94})
const faults=[]
p.on('pageerror',e=>faults.push(e.message))
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
p.on('console',m=>{if(m.type()==='error')faults.push(m.text())})
const key=k=>p.keyboard.press(k)
const mode=id=>p.waitForSelector('body[data-view='+id+']')
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const position=()=>p.locator('[data-person=zhou]').evaluate(el=>[parseFloat(el.style.left),parseFloat(el.style.top)])

async function switchView(print){
  await key('v')
  await p.waitForURL(url=>(url.searchParams.get('style')==='woodcut')===print)
  await p.waitForTimeout(400)
}

try{
  await p.goto('http://127.0.0.1:2050/?campaign=686347844&style=woodcut')
  await click('new');await click('enter');await mode('room')
  await p.waitForTimeout(520)
  const start=await position()
  await key('e');await mode('close')
  await key('ArrowRight');await p.mouse.move(819,391);await p.mouse.wheel(0,-235)
  await snap('observe')
  await key('t');await p.waitForSelector('#choices:visible')
  await key('Escape');await key('Escape');await mode('room')
  assert.deepEqual(await position(),start)

  await p.locator('[data-item=store]').click()
  await p.locator('#work span').filter({hasText:/开箱翻找/}).waitFor()
  await p.waitForTimeout(1420)
  await snap('search')
  await p.locator('#folio[data-page=warehouse]:visible').waitFor()
  assert.equal((await saved()).stock.food,9)
  await key('Escape')
  const atBox=await position()
  assert.ok(atBox[0]<30)

  await p.mouse.click(889,690)
  await p.waitForFunction(()=>parseFloat(document.querySelector('[data-person=zhou]').style.left)>51)
  await p.waitForTimeout(980)
  const after=await position()
  assert.ok(atBox[0]+17<after[0])
  await snap('after')
  await switchView(false)
  assert.deepEqual(await position(),after)
  await snap('sculpt')
  await switchView(true)
  assert.deepEqual(await position(),after)
  assert.equal((await saved()).stock.food,9)
  assert.equal((await saved()).seed,686347844)

  await key('Space');await click('home');await mode('title')
  assert.equal(new URL(p.url()).searchParams.get('style'),'woodcut')
  await click('continue');await mode('room')
  assert.equal((await saved()).stock.food,9)
  assert.deepEqual(faults,[])
  console.log('PASS observation, return, crate, continued walk, both styles, position, food, seed and resume')
}finally{await browser.close()}
