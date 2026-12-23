import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio/furniture'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1672,height:941}})
  const faults=[]
  page.on('pageerror',e=>faults.push(e.message))
  page.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
  const box=id=>page.locator('[data-person="'+id+'"]').boundingBox()
  const wait=n=>page.waitForTimeout(n)
  const capture=name=>page.screenshot({path:output+'/'+name+'.jpg',quality:96,clip:{x:88,y:167,width:938,height:651}})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
  await page.waitForSelector('body[data-view=room]')
  await page.mouse.move(568,475)
  await page.mouse.wheel(0,-490)
  await page.mouse.move(950,800)
  await wait(500)
  await capture('chair-seated')
  const dad=await box('dad')
  await page.mouse.click(dad.x+dad.width/2,dad.y+dad.height*.48)
  await page.locator('#verbs [data-do=talk]').click()
  await page.locator('#choices [data-do=ask-duty]').click()
  await page.mouse.move(950,800)
  await wait(1250)
  await capture('chair-listen')
  await page.waitForFunction(()=>!document.querySelector('#verbs').hidden&&document.querySelector('#verbs strong')?.textContent.includes('父亲'),null,{timeout:20000})
  const zhou=await box('zhou')
  assert.ok(zhou.x<dad.x-150&&zhou.x>dad.x-355)
  await capture('chair-talk')
  await page.mouse.move(568,475)
  await page.mouse.wheel(0,630)
  await wait(400)
  await page.mouse.click(808,726)
  await page.mouse.move(1000,820)
  await wait(1300)
  await capture('chair-aisle')
  await page.waitForFunction(()=>{
    const r=document.querySelector('[data-person=zhou]').getBoundingClientRect()
    return Math.hypot(r.left+r.width/2-808,r.bottom-726)<5
  },null,{timeout:17000})
  await capture('chair-sofa')
  assert.deepEqual(faults,[])
  console.log('PASS seated talk, approach at the open side, walk around furniture to the front rug')
}finally{await browser.close()}
