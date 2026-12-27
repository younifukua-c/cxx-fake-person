import {campaignReady,walkToGate} from './gate-input.mjs'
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
// Check the whole passive wait. A toast that fades before a screenshot
// still discloses the visitor just as much as a permanent bell icon.
await p.addInitScript(()=>{
  window.gateNotices=[]
  window.tools={}
  function sample(){
    for(const el of document.querySelectorAll('#sounds .soundMark:not([data-cue])')){
      const tool=el.querySelector('.foley .tool')
      if(!tool||el.textContent||el.querySelector('.echo')||!(parseFloat(el.style.getPropertyValue('--beat'))>0))continue
      const opacity=Number(getComputedStyle(el).opacity)
      if(!(opacity>0)||!el.getBoundingClientRect().width)continue
      const state=window.tools[el.dataset.sound]??={poses:[],opacity}
      const transform=getComputedStyle(tool).transform
      if(state.poses.length<2&&!state.poses.includes(transform))state.poses.push(transform)
    }
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
  document.addEventListener('DOMContentLoaded',()=>{
    const ui=document.querySelectorAll('#sounds,#toast,#line,#incident,#aside,#hud,#lifeTools')
    const observer=new MutationObserver(()=>{
      if(!document.querySelector('body[data-view=room] #opening[hidden]'))return
      for(const node of ui){
        if(node.querySelector('[data-sound=bell],[data-cue=bell],[data-do=life-answer],[data-do=life-gate]')||
          /门铃|有人摇铃|有人敲门|门廊上响|铁门外有人/.test(node.textContent)||
          node.id==='hud'&&/\d+:\d{2}/.test(node.textContent)){
          window.gateNotices.push([node.id,node.textContent])
          observer.disconnect()
          break
        }
      }
    })
    for(const node of ui)observer.observe(node,{childList:true,subtree:true,characterData:true})
  })
})
const snap=name=>p.screenshot({path:out+'/listen-'+name+'.jpg',quality:94})
const heard=(name,count=1)=>p.waitForFunction(([file,n])=>window.played.filter(a=>a.name===file).length>=n,[name,count],{timeout:45000})
const seen=(kind,count=1)=>p.waitForFunction(([id,n])=>window.tools[id]?.poses.length>=n,[kind,count],{timeout:45000})
try{
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await campaignReady(p)
  await p.keyboard.down('Shift')
  await p.mouse.move(1110,584,{steps:6})
  await p.keyboard.up('Shift')
  await heard('gate')
  await heard('chop')
  await seen('cut',2)
  await snap('behind')
  assert.equal(await p.locator('#sounds [data-cue=bell],#sounds [data-sound=bell]').count(),0)
  await heard('stir')
  await seen('stir')
  assert.equal(await p.locator('#sounds [data-sound=cut]').count(),0)
  await snap('stir')
  await p.waitForFunction(()=>window.played.filter(a=>a.name==='gate').every(a=>a.end))
  assert.ok(await p.locator('#aside').isHidden())
  assert.ok(await p.locator('#verbs').isHidden())
  assert.ok(await p.locator('body[data-zone=hall][data-view=room]').count())
  assert.equal(await p.locator('[data-speed="1"]').getAttribute('aria-pressed'),'true')
  // Observe the tool during the first pass. The short polish action can
  // already be over by the time a zoom and speed change have settled.
  await p.locator('[data-speed="2"]').click()
  await Promise.all([heard('polish'),seen('clean')])
  await p.locator('[data-speed="1"]').click()
  await p.mouse.move(308,245)
  await p.mouse.wheel(0,-320)
  await p.waitForTimeout(850)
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
  assert.equal(sounds.filter(n=>n==='gate').length,1)
  assert.deepEqual(await p.evaluate(()=>window.gateNotices),[])
  await walkToGate(p)
  assert.deepEqual(await p.evaluate(()=>window.gateNotices),[])
  assert.equal(await p.evaluate(()=>window.played.filter(a=>a.name==='gate').length),1)
  assert.deepEqual(faults,[])
  console.log('PASS one audible bell, no prompt or countdown, footsteps, cleaning and voluntary gate visit',Array.from(new Set(sounds)).join(', '))
}catch(e){
  await snap('error')
  console.error(faults,await p.evaluate(()=>({audio:window.played?.filter(a=>!['heel','toe'].includes(a.name)),
    zone:document.body.dataset.zone,tools:window.tools,marks:[...document.querySelectorAll('#sounds .soundMark')].map(e=>e.dataset.sound)})))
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
