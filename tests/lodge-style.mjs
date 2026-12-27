import {walkToGate} from './gate-input.mjs'
import {usePlace} from './place-input.mjs'
import {groundPixel} from './ground-input.mjs'
import {placePoint,placeZone} from '../src/core/interaction-range.js'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/InspectionFocus/style'

await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1672,height:941}})
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||21000))
const click=id=>p.locator('[data-cmd="'+id+'"]:visible').last().click()
const snap=name=>p.screenshot({path:output+'/style-'+name+'.jpg',quality:94})
let amberLoaded=false
p.on('response',r=>{if(r.ok()&&r.url().endsWith('/trail-clothes.webp'))amberLoaded=true})
const faults=[]
p.on('pageerror',e=>faults.push(e.message))
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
p.on('console',m=>{if(m.type()==='error')faults.push(m.text())})
const key=k=>p.keyboard.press(k)
const mode=id=>p.waitForSelector('body[data-view='+id+']')
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const position=()=>p.locator('[data-person=zhou]').evaluate(el=>[parseFloat(el.style.left),parseFloat(el.style.top)])

// The camera can follow the keeper. Screen percentages alone do not say
// whether the actor crossed the door or reached the work site.
async function atSite(id){
  const zone=placeZone(id)
  await p.waitForSelector('body[data-zone='+zone+']')
  const [u,v]=await groundPixel(p,zone,placePoint(id))
  const [x,y]=await position(),rect=await p.locator('#stage').boundingBox()
  const error=Math.hypot(rect.x+x*rect.width/100-u,rect.y+y*rect.height/100-v)
  assert.ok(error<3,id+' footpoint drift '+error+'px')
}

async function switchView(print){
  await key('v')
  await p.waitForURL(url=>(url.searchParams.get('style')==='woodcut')===print)
  await p.waitForTimeout(400)
}

try{
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=686347844&style=woodcut')
  await click('new');await mode('room')
  await walkToGate(p)
  await p.locator('#verbs:visible').waitFor()
  await p.waitForTimeout(520)
  const start=await position()
  await p.keyboard.down('c')
  await p.locator('#residents.identifying').waitFor()
  await p.waitForFunction(()=>document.querySelector('[data-person=gu] span').textContent==='来客')
  assert.equal(await p.locator('#residents button[hidden] span:visible').count(),0)
  await snap('recognition')
  await p.keyboard.up('c')
  await p.locator('#residents.identifying').waitFor({state:'detached'})
  await key('e');await p.waitForSelector('body[data-view=close][data-orbit=true]')
  await key('ArrowRight');await p.mouse.move(819,391);await p.mouse.wheel(0,-235)
  await snap('observe')
  await key('t');await p.waitForSelector('#choices:visible')
  await key('Escape');await key('Escape');await mode('room')
  assert.deepEqual(await position(),start)

  await usePlace(p,'home')
  await p.locator('body[data-zone=hall]').waitFor()
  await usePlace(p,'store')
  await p.locator('#work span').filter({hasText:/开箱翻找/}).waitFor()
  await p.waitForTimeout(1420)
  await snap('search')
  await p.locator('#folio[data-page=warehouse]:visible').waitFor()
  assert.equal((await saved()).stock.food,9)
  await key('Escape')
  await atSite('store')

  // Choose to work after approaching the bed.
  await usePlace(p,'garden','tend')
  await p.locator('#garden canvas').waitFor({timeout:45000})
  await key('Escape')
  await p.locator('#garden').waitFor({state:'detached'})
  await atSite('garden')
  const after=await position()
  await snap('after')
  await switchView(false)
  assert.deepEqual(await position(),after)
  assert.ok(amberLoaded,'The default 3D visitor carries the orange trail outfit')
  await p.keyboard.down('c')
  await p.waitForSelector('#residents.identifying [data-person=zhou].portrait')
  await p.keyboard.up('c')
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
