import {chromium} from 'playwright-core'
import {storyRisk} from './story-risk.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const output=process.env.INSPECTION_OUTPUT||'.work'
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  await mkdir(output,{recursive:true})
  const p=await b.newPage({viewport:{width:1440,height:810}})
  await storyRisk(p)
  p.setDefaultTimeout(15500)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const action=async name=>p.locator('[data-do="'+name+'"]:visible').first().click()
  const shot=async name=>{await p.waitForTimeout(420);await p.screenshot({path:output+'/'+name+'.jpg',quality:95})}
  const key=k=>p.keyboard.press(k)
  const load=async seed=>{
    await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed='+seed)
    await p.waitForSelector('body[data-view=room]')
  }
  for(const [seed,id] of [[11,'gu'],[2,'mom'],[5,'dad']]){
    await load(seed)
    if(id!=='gu'){
      const box=await p.locator('[data-person="'+id+'"]').boundingBox()
      await p.mouse.click(box.x+box.width/2,box.y+box.height*.55)
      await p.locator('#verbs strong').getByText(id==='dad'?'父亲':'母亲').waitFor()
    }
    await action('watch')
    await p.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
    await p.mouse.move(720,404);await p.mouse.wheel(0,710);await p.waitForTimeout(400)
    await p.mouse.move(615,422);await p.mouse.wheel(0,-530)
    await shot(id+'-six')
  }
  await load(1)
  await key('e');await p.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
  await key('r');await p.waitForTimeout(360)
  await p.mouse.click(683,540);await action('kit')
  const kit=p.locator('.inspect-print.kit')
  await kit.waitFor()
  const box=await kit.boundingBox()
  await p.mouse.click(box.x+.65*box.width,box.y+.71*box.height)
  await action('ask-screen');await action('dress');await p.waitForTimeout(2000)
  await key('t');await action('ask-family')
  await key('t');await action('ask-contact')
  assert.equal(await p.getAttribute('body','data-gesture'),'phone')
  await shot('ordinary')
  assert.match(await p.locator('#line').innerText(),/没联系上/)
  assert.equal(await p.locator('body').getAttribute('data-view'),'close')
  await key('q');await action('refuse')
  assert.match(await p.locator('#results').innerText(),/正常/)
  await shot('ordinary-end')
  await action('again')
  assert.equal(new URL(p.url()).searchParams.get('seed'),'1')
  await p.locator('[data-speed="4"]').click()
  await p.waitForTimeout(1050)
  await p.locator('[data-speed="1"]').click()
  await action('pause')
  await action('reroll')
  assert.notEqual(new URL(p.url()).searchParams.get('seed'),'1')
  assert.deepEqual(errors,[])
  console.log('PASS three hand cameras, ordinary phone story, replay, fast-forward and new seed')
}finally{await b.close()}
