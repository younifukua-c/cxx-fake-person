import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
p.setDefaultTimeout(30000)
const faults=[]
p.on('pageerror',e=>faults.push(e.message))
p.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,260))})
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
const key=k=>p.keyboard.press(k)
const btn=k=>p.locator('[data-do="'+k+'"]:visible').first().click()
const visible=selector=>p.locator(selector).first().waitFor()
const shot=async k=>{
  await p.waitForTimeout(420)
  await p.screenshot({path:'.work/inspect-'+k+'.jpg',quality:95})
}
const point=async(x,y)=>{
  const r=await p.locator('.inspect-print.kit').boundingBox()
  await p.mouse.click(r.x+x*r.width,r.y+y*r.height)
}
const drag=async(x,y,dx,dy,button='left')=>{
  await p.mouse.move(x,y)
  await p.mouse.down({button})
  await p.mouse.move(x+dx,y+dy,{steps:6})
  await p.mouse.up({button})
}
const room=()=>visible('body[data-view=room]')
const live=()=>visible('body[data-orbit=true]')
const player=()=>p.locator('[data-person=zhou]').boundingBox()
const ask=async k=>{await key('t');await btn('ask-'+k)}
try{
  await mkdir('.work',{recursive:true})
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0&figures=amber')
  await room()
  const start=await player()
  await key('e');await live();await shot('visitor')
  await drag(340,300,228,32);await shot('profile')
  await drag(340,300,385,-32);await shot('back')
  await p.mouse.click(720,560);await btn('kit');await point(.5,.61)
  await btn('ask-bag');assert.match(await p.locator('#line').textContent(),/林场/)
  await key('r')
  await p.mouse.move(733,260);await p.mouse.wheel(0,-320)
  await drag(520,480,120,60,'right');await shot('zoom');await key('r')
  await p.waitForTimeout(350)
  await p.mouse.click(836,483);await btn('kit')
  await visible('.inspect-print.kit')
  await point(.33,.73)
  assert.match(await p.locator('#choices').innerText(),/空的/)
  await point(.65,.71);await shot('phone')
  assert.equal(await p.locator('#choices [data-do=ask-contact]').count(),0)
  await btn('ask-screen');await btn('dress')
  await p.waitForTimeout(2200)
  await ask('family');await ask('contact')
  await visible('body[data-view=insert]');await shot('black')
  assert.match(await p.locator('#line').textContent(),/这就是我女儿/)
  await key('Escape');await visible('body[data-orbit=true][data-view=close]')
  await key('Escape');await room()
  assert.ok(Math.abs((await player()).x-start.x)<1&&Math.abs((await player()).y-start.y)<1)
  for(const [id,x,y,topic] of [['dad',.34,.69,'hand'],['mom',.5,.55,'herb']]){
    const r=await p.locator('[data-person='+id+']').boundingBox()
    await p.mouse.click(r.x+r.width/2,r.y+.51*r.height)
    await p.locator('#verbs strong').getByText(id==='mom'?'母亲':'父亲').waitFor()
    await btn('watch');await live();await shot(id)
    await p.mouse.click(744,566);await btn('kit')
    await visible('.inspect-print.kit');await point(x,y);await shot(id+'-pocket')
    await btn('ask-'+topic)
    assert.match(await p.locator('#line').textContent(),id==='dad'?/谷仓/:/迷迭香/)
    await key('Escape');await room()
  }
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
  await room();await btn('sign');await visible('body[data-view=insert]')
  await key('Escape');await btn('decide');await btn('admit');await room()
  await key('q');await visible('body[data-view=patrol]')
  await key('f');await live();await shot('barn')
  await key('f');await visible('body[data-orbit=false]')
  await key('q');await p.getByText(/22:08.*盥洗室/).waitFor()
  await key('f');await live();await shot('washroom')
  await key('Escape');await room()
  assert.deepEqual(faults,[])
  console.log('PASS orbit, bag, real pockets, locked questions, black phone, same position, parents and return visits')
}catch(e){
  await shot('failed')
  console.log(faults,(await p.locator('body').innerText()).slice(-310))
  throw e
}finally{await browser.close()}
