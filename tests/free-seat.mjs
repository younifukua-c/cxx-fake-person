import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {seats} from '../src/core/furniture.js'

const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/PropCare'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1672,height:941}})
const faults=[]
page.setDefaultTimeout(90000)
page.on('pageerror',e=>faults.push(e.message))
const capture=name=>page.screenshot({path:output+'/'+name+'.jpg',quality:95,clip:{x:435,y:92,width:650,height:520}})
try{
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
  await page.waitForSelector('body[data-view=room]')
  await page.locator('[data-speed="4"]').click()
  for(const key of ['stool','dining-near','dining-east','dining-west','dining-far']){
    const [x,y]=seats[key].pad
    await page.mouse.click(x,y-7)
    await page.mouse.move(990,820)
    await page.waitForFunction(id=>document.querySelector('#stage').dataset.seat===id,key,{timeout:55000})
    await page.waitForTimeout(550)
    await capture(key)
    console.log('PASS',key)
  }
  await page.mouse.click(754,472)
  await page.waitForFunction(()=>!document.querySelector('#stage').dataset.seat)
  await page.waitForFunction(()=>{
    const r=document.querySelector('[data-person=zhou]').getBoundingClientRect()
    return Math.hypot(r.left+r.width/2-754,r.bottom-472)<4
  })
  assert.deepEqual(faults,[])
  console.log('PASS stand, leave the table and reach the carpet')
}catch(e){
  await capture('seat-error')
  console.log(faults,await page.locator('[data-person=zhou]').boundingBox(),await page.locator('#stage').getAttribute('data-seat'))
  throw e
}finally{await browser.close()}
