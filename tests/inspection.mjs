import {chromium} from 'playwright-core'
import {storyRisk} from './story-risk.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
await storyRisk(p)
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||30000))
const faults=[]
const maps=new Set()
p.on('pageerror',e=>faults.push(e.message))
p.on('request',r=>{
  if(/\/art\/(?:gu-action|signing|gu|port|starboard|palms|boots|eyes|counter|mom-hands|dad-hands)\.webp$/.test(r.url()))faults.push(r.url())
})
p.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,260))})
p.on('response',r=>{
  if(r.status()>=400)faults.push(r.url())
  const match=r.url().match(/inspect-(gu|dad|mom)-(color|normal|cavity)\.webp$/)
  if(match&&r.ok())maps.add(match[1]+'-'+match[2])
})
const key=k=>p.keyboard.press(k)
const btn=k=>p.locator('[data-do="'+k+'"]:visible').first().click()
const visible=selector=>p.locator(selector).first().waitFor()
const out=process.env.INSPECTION_OUTPUT||'.work'
const shot=async k=>{
  await p.waitForTimeout(420)
  await p.screenshot({path:out+'/inspect-'+k+'.jpg',quality:95})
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
const live=()=>visible('body[data-orbit=true] #stage[data-sculpt]')
const player=()=>p.locator('[data-person=zhou]').boundingBox()
const ask=async k=>{await key('t');await btn('ask-'+k)}
try{
  await mkdir(out,{recursive:true})
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0&figures=amber')
  await room()
  assert.equal(maps.size,0,'Room must not load any close-up textures')
  const start=await player()
  await key('e');await live();await shot('visitor')
  assert.equal(await p.locator('[data-do=orbit]').count(),0)
  assert.equal(await p.locator('#stage').getAttribute('data-sculpt'),'MH_GuWeidong')
  await p.mouse.click(720,272);await key('ArrowRight');await live()
  await shot('inspect-turn');await key('r')
  await drag(340,300,228,32);await shot('profile')
  await drag(340,300,385,-32);await shot('back')
  await p.mouse.click(720,560);await btn('kit');await point(.5,.61)
  await btn('ask-bag');assert.match(await p.locator('#line').textContent(),/林场/)
  await key('r')
  await p.mouse.move(733,260);await p.mouse.wheel(0,-320)
  await drag(520,480,120,60,'right');await shot('zoom');await key('r')
  await p.waitForTimeout(350)
  // Aim inside the front panel, clear of both backpack straps as he breathes.
  await p.mouse.click(683,540);await btn('kit')
  await visible('.inspect-print.kit')
  await point(.33,.73)
  assert.match(await p.locator('#choices').innerText(),/空的/)
  await point(.65,.71);await shot('phone')
  assert.equal(await p.locator('#choices [data-do=ask-contact]').count(),0)
  await btn('ask-screen');await btn('dress')
  await p.waitForTimeout(2200)
  await ask('family');await ask('contact')
  await visible('body[data-view=close][data-orbit=true][data-gesture=phone]')
  await p.waitForTimeout(2600);await shot('black')
  assert.match(await p.locator('#line').textContent(),/这就是我女儿/)
  await drag(310,320,237,0);await shot('phone-side')
  await key('r');await p.waitForTimeout(200)
  await key('Escape');await visible('body[data-orbit=true][data-view=close]')
  await key('Escape');await room()
  const returned=await player()
  assert.ok(Math.abs(returned.x-start.x)<1&&Math.abs(returned.y-start.y)<1,JSON.stringify({start,returned}))
  for(const [id,x,y,topic] of [['dad',.34,.69,'hand'],['mom',.5,.55,'herb']]){
    await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
    await room()
    // A moving resident can be behind a prop's clickable icon, particularly
    // at the stove. Pick an exposed point on the same person's upper body.
    const visiblePoint=await p.waitForFunction(id=>{
      const el=document.querySelector('[data-person='+id+']')
      if(!el||el.hidden)return
      const r=el.getBoundingClientRect()
      for(const t of [.38,.31,.23,.54,.61]){
        const x=r.x+r.width/2,y=r.y+t*r.height
        const target=document.elementFromPoint(x,y)
        if(target?.id==='stage')return [x,y]
      }
    },id)
    await p.mouse.click(...await visiblePoint.jsonValue())
    await p.locator('#verbs strong').getByText(id==='mom'?'母亲':'父亲').waitFor()
    await btn('watch');await live();await shot(id)
    assert.equal(await p.locator('#stage').getAttribute('data-sculpt'),id==='dad'?'MH_ZhouJianshan':'MH_ShenLan')
    await p.mouse.click(744,566);await btn('kit')
    await visible('.inspect-print.kit');await point(x,y);await shot(id+'-pocket')
    await btn('ask-'+topic)
    assert.match(await p.locator('#line').textContent(),id==='dad'?/谷仓/:/迷迭香/)
    await key('Escape');await room()
  }
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
  await room();await btn('sign');await visible('body[data-view=room][data-gesture=write]')
  await key('Escape');await btn('decide');await btn('admit');await room()
  await key('q');await visible('body[data-view=patrol]')
  await live();await shot('barn')
  await key('f');await live()
  await key('q');await p.getByText(/22:08.*盥洗室/).waitFor()
  await live();await shot('washroom')
  await p.mouse.click(160,270);await btn('ask-mirrorTalk');await live()
  await key('Escape');await room()
  // A newly created campaign uses the same path as a single-night run.
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0')
  await visible('body[data-view=title]')
  for(const cmd of ['new','enter'])await p.locator('[data-cmd="'+cmd+'"]:visible').first().click()
  await room()
  await p.locator('[data-cue=bell]').dblclick()
  await visible('#verbs:visible')
  await key('e');await live()
  await shot('ranger')
  assert.equal(await p.locator('#stage').getAttribute('data-sculpt'),'MH_GuWeidong')
  await drag(456,300,210,0)
  await shot('ranger-side')
  await key('r');await p.mouse.move(738,274);await p.mouse.wheel(0,-320)
  await shot('ranger-near')
  await key('Escape');await room()
  for(const [id,asset] of [['gu','MH_GuWeidong'],['dad','MH_ZhouJianshan'],['mom','MH_ShenLan']]){
    const entry=id==='gu'?'seed=0&figures=olive&inspect=gu':'seed=1&inspect='+id
    await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?'+entry)
    await live()
    assert.equal(await p.locator('#stage').getAttribute('data-sculpt'),asset)
    await shot('entry-'+id)
    if(id==='gu'){
      await p.mouse.move(720,400);await p.mouse.wheel(0,590)
      await shot('olive-body')
      await drag(480,387,570,0);await shot('olive-rear')
      await p.mouse.click(764,375);await btn('kit');await visible('.inspect-print.kit')
      await point(.5,.61);await btn('ask-bag')
      assert.match(await p.locator('#line').textContent(),/林场/)
    }
    await key('Escape');await room()
  }
  assert.deepEqual(faults,[])
  assert.deepEqual([...maps].sort(),['gu-cavity','gu-color','gu-normal'])
  console.log('PASS orbit, bag, real pockets, locked questions, black phone, same position, parents and return visits')
}catch(e){
  await shot('failed')
  console.log(faults,(await p.locator('body').innerText()).slice(-310))
  throw e
}finally{await browser.close()}
