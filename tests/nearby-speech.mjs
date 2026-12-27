import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {playURL,outputFor} from './play-session.mjs'
import {campaignReady} from './gate-input.mjs'
import {messageLine} from '../src/languages.js'

const out=outputFor('nearby-speech')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const page=await browser.newPage({viewport:{width:1440,height:810}})
page.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||60000))
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:96})
try{
  // Only set weather and marks. The normal day clock must start the
  // conversation and the same visible words must accept the pointer.
  await page.route('**/src/vigil.js*',async route=>{
    const response=await route.fetch()
    const body=await response.text()
    await route.fulfill({response,body:body+'\n'+`
      import {moveZone} from './core/grounds.js'
      import {setEnvironment} from './core/environment-preview.js'
      window.atWatch=()=>world.people.dad.person.dailyTarget==='check'
      window.nearbyRain=()=>{
        moveZone(world.player,'hall',[1098,675],0)
        moveZone(world.people.dad,'hall',[1191,710],Math.PI)
        setEnvironment(run,'weather','rain')
      }
      window.speechFacts=()=>({
        words:run.life.memories.dad?.filter(line=>line.lineKey==='nearby.reply.rain').length,
        at:[world.player.person.x,world.player.person.y],
        person:world.player.person.inviter?.id,
        guest:run.guest
      })
    `})
  })
  await page.goto(playURL+'/?campaign=0&new=1&lang=zh-CN')
  await campaignReady(page)
  await page.waitForFunction(()=>window.atWatch?.())
  await page.evaluate(()=>window.nearbyRain())
  const rain=messageLine('nearby.rain').text
  const words=page.locator('#lifeHud .asideLine[data-speaker=dad]:enabled').filter({hasText:rain})
  await words.waitFor()
  assert.equal(await page.locator('#lifeHud .invite:visible,#lifeHud .asideLine:visible').count(),1)
  assert.equal(await page.locator('#line').getByText(rain).count(),0)
  await shot('rain')
  await words.click()
  const reply=page.locator('#lifeHud .asideLine[data-speaker=zhou]:disabled')
  await reply.waitFor()
  assert.equal(await reply.innerText(),messageLine('nearby.reply.rain').text)
  assert.equal(await page.locator('#lifeHud .invite:visible,#choices:visible,#placeMenu:visible').count(),0)
  await shot('answer')
  const facts=await page.evaluate(()=>window.speechFacts())
  assert.equal(facts.words,1)
  assert.equal(facts.guest,'waiting')
  assert.deepEqual(facts.at,[1098,675])
  await reply.waitFor({state:'hidden'})
  assert.equal(await words.count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS nearby weather and direct reply',facts)
}catch(error){
  console.error(errors,await page.evaluate(()=>window.speechFacts?.()).catch(()=>null))
  await shot('failed').catch(()=>{})
  throw error
}finally{await browser.close()}
