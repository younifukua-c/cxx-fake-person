import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'

const dir='E:/temp/Pineveil/Studio/'
assert.ok(process.env.TEMP.startsWith('E:'))
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1360,height:870}})
 page.on('pageerror',e=>console.error(e.message))
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-500))})
 await page.goto('http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT||2051)+'/?view=mouth')
 await page.waitForSelector('body[data-ready=true]')
 await page.click('#freeze')
 await page.waitForTimeout(500)
 const {mouse}=page
 const save=async name=>{
   await page.waitForTimeout(350)
   await page.screenshot({clip:{x:123,y:154,width:685,height:534},path:dir+'nostril-'+process.argv[2]+'-'+name+'.jpg',quality:97})
 }
 await save('mouth')
 await mouse.move(423,400);await mouse.wheel(0,-104)
 await mouse.down();await mouse.move(423,310,{steps:10});await mouse.up()
 await save('below')
 await mouse.down();await mouse.move(318,338,{steps:12});await mouse.up()
 await save('side')
}finally{await browser.close()}
