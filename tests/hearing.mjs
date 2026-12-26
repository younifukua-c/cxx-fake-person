import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {monitorRoom} from './room-audio.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Hearing'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const viewport={width:1440,height:810},record=process.argv.includes('--record')
const p=await browser.newPage({viewport,...(record?{recordVideo:{dir:out,size:viewport}}:{})})
if(process.env.PINEVEIL_TEST_TIMEOUT)p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT))
const faults=[]
p.on('pageerror',e=>faults.push(e.message))
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
await p.addInitScript(monitorRoom,record)
const snap=name=>p.screenshot({path:out+'/listen-'+name+'.jpg',quality:94})
const heard=(name,count=1)=>p.waitForFunction(([file,n])=>window.played.filter(a=>a.name===file).length>=n,[name,count],{timeout:45000})
const bell=p.locator('#sounds [data-cue=bell]')
const incidental=p.locator('#sounds .soundMark:not([data-cue])')
const glyph=kind=>p.locator('#sounds [data-sound='+kind+'] .foley .tool')
try{
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await bell.waitFor()
  await p.keyboard.down('Shift')
  await p.mouse.move(1110,584,{steps:6})
  await p.keyboard.up('Shift')
  await heard('gate')
  await heard('chop')
  await glyph('cut').waitFor({state:'visible',timeout:3000})
  const knife=await glyph('cut').evaluate(el=>getComputedStyle(el).transform)
  await p.waitForFunction(first=>{
    const tool=document.querySelector('#sounds [data-sound=cut] .tool')
    return tool&&getComputedStyle(tool).transform!==first
  },knife,{timeout:2900})
  assert.equal(await incidental.locator('.echo').count(),0)
  await snap('behind')
  const b=await bell.boundingBox()
  assert.ok(b.x>viewport.width*.83&&b.y>viewport.height*.43)
  assert.match(await bell.innerText(),/门铃在响，会是谁？/)
  assert.ok(await incidental.count())
  const cadence=await bell.evaluate(el=>parseFloat(el.style.getPropertyValue('--beat')))
  const quiet=await incidental.evaluateAll(els=>els.map(el=>({
    text:el.textContent,width:el.getBoundingClientRect().width,period:parseFloat(el.style.getPropertyValue('--beat'))
  })))
  assert.ok(quiet.every(q=>!q.text&&q.width<b.width&&q.period>cadence))
  await heard('stir')
  await glyph('stir').waitFor({timeout:2500})
  assert.equal(await glyph('cut').count(),0)
  await snap('stir')
  await heard('gate',2)
  await bell.click()
  await p.locator('[data-do=life-answer]').click()
  await bell.waitFor({state:'detached'})
  await p.waitForFunction(()=>window.played.filter(a=>a.name==='gate').every(a=>a.end))
  await p.waitForTimeout(950)
  if(await p.locator('#aside').isVisible())await p.keyboard.press('Escape')
  await p.locator('[data-speed="4"]').click()
  await heard('polish')
  await p.locator('[data-speed="1"]').click()
  await p.mouse.move(308,245)
  await p.mouse.wheel(0,-320)
  await p.waitForTimeout(850)
  await glyph('clean').waitFor({timeout:2500})
  await snap('cloth')
  await heard('polish',2)
  // Turn back toward the chair. The familiar polishing sound now has a visible source.
  await p.keyboard.down('Shift')
  await p.mouse.move(175,194,{steps:8})
  await p.waitForTimeout(980)
  await p.keyboard.up('Shift')
  await snap('visible')
  await p.waitForTimeout(1300)
  const sounds=await p.evaluate(()=>window.played.map(a=>a.name))
  assert.ok(sounds.includes('heel')||sounds.includes('toe'))
  assert.equal(sounds.filter(n=>n==='gate').length,2)
  assert.deepEqual(faults,[])
  console.log('PASS hidden kitchen, two bells, response silences bell, footsteps and sustained cleaning',Array.from(new Set(sounds)).join(', '))
}catch(e){
  await snap('error')
  console.error(faults,await p.evaluate(()=>window.played?.slice(-5)))
  throw e
}finally{
  try{
    if(record){
      const clip=p.video()
      const mix=await p.evaluate(()=>window.finishMix?.())
      await p.context().close()
      if(mix)await writeFile(out+'/room.webm',Buffer.from(mix,'base64'))
      await clip.saveAs(out+'/game.webm')
    }
  }finally{await browser.close()}
}
