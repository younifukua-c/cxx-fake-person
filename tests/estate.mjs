import {campaignReady,walkToGate} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {instrumentMaterials,recordMaterials} from './estate-materials.mjs'
import {farmPoint} from './place-input.mjs'
const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/ManorLight/estate'
await mkdir(out,{recursive:true})
if(process.platform==='win32')Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const p=await browser.newPage({viewport:{width:1600,height:900}})
  p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||75000))
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  p.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  const shot=id=>p.screenshot({path:out+'/'+id+'.jpg',quality:96})
  const inventory=process.argv.includes('--materials')
  if(inventory)await instrumentMaterials(p)
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await p.waitForSelector('canvas[data-world=estate]')
  await campaignReady(p)
  await p.waitForTimeout(1250)
  await shot('daily')
  await p.keyboard.press('Home')
  await p.waitForTimeout(380)
  await shot('wide')
  if(inventory)await recordMaterials(p,out)
  async function check(name,x,y,zoom){
    await p.keyboard.press('Home')
    await p.mouse.move(x,y)
    await p.mouse.wheel(0,-zoom)
    await p.waitForTimeout(650)
    await shot(name)
  }
  await p.keyboard.press('Home')
  const [px,py]=await farmPoint(p,'pen')
  await p.mouse.move(px,py)
  await p.mouse.wheel(0,-685)
  await p.waitForTimeout(650)
  await shot('pen')
  await check('hearth',329,273,660)
  await check('porch',920,447,565)
  await check('garden',748,711,626)
  await p.keyboard.press('r')
  await walkToGate(p)
  await p.waitForSelector('body[data-zone=yard]',{timeout:36000})
  await p.waitForSelector('#verbs:visible')
  await check('gate',1420,644,530)
  assert.deepEqual(errors,[])
  console.log('PASS active 3D estate, room, yard, plots and gate')
}finally{await browser.close()}
