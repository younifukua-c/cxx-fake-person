import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1500,height:920}})
page.on('pageerror',e=>console.log(e))
page.on('response',r=>{if(!r.ok())console.log(r.status(),r.url())})
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,600))})
const snap=async name=>{await page.waitForTimeout(540);await page.screenshot({path:'E:/temp/Pineveil/Studio/'+name+'.jpg',quality:95})}
try{
 await page.goto('http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051)+'/')
 await page.waitForSelector('body[data-ready=true]',{timeout:18000})
 await snap('studio')
 await page.click('#freeze')
 const adjust=async(k,v)=>{await page.fill('#n-'+k,String(v));await page.press('#n-'+k,'Enter')}
 const tab=i=>page.click('[data-id="'+i+'"]')
 await tab(1)
 for(const value of [-100,0,100]){await adjust('browGap',value);await snap('brows'+value)}
 await adjust('browGap',0)
 await tab(6);await adjust('earTip',84);await snap('ear')
 await tab(7);await snap('hand')
 await tab(2);await snap('mouth')
 await tab(0);await page.click('[data-choice=front]')
 await tab('female');await adjust('years',26);await snap('female')
 await tab('male');await adjust('years',71);await adjust('wear',52)
 await tab(4);await adjust('fold',65);await snap('years')
 await page.click('#reset')
 await page.click('[data-choice=side]')
 await snap('side')
 await page.click('[data-choice=front]')
 await page.click('[data-id="5"]')
 await snap('body')
 await page.click('[data-id="4"]')
 await page.click('[data-id=dew]')
 await snap('skin')
}finally{await browser.close()}
