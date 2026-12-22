import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1500,height:920}})
page.on('pageerror',e=>console.log(e))
page.on('response',r=>{if(!r.ok())console.log(r.status(),r.url())})
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,600))})
const snap=async name=>{await page.waitForTimeout(540);await page.screenshot({path:'E:/temp/Pineveil/Studio/'+name+'.jpg',quality:95})}
try{
 await page.goto('http://127.0.0.1:2051/')
 await page.waitForSelector('body[data-ready=true]',{timeout:18000})
 await snap('studio')
 await page.click('[data-choice=side]')
 await snap('side')
 await page.click('[data-choice=front]')
 await page.click('[data-id="5"]')
 await snap('body')
 await page.click('[data-id="4"]')
 await page.click('[data-id=dew]')
 await snap('skin')
}finally{await browser.close()}
