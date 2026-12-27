import {campaignReady} from './gate-input.mjs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {monitorRoom} from './room-audio.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Footfalls'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const viewport={width:1440,height:810},record=process.argv.includes('--record')
const p=await browser.newPage({viewport,...(record?{recordVideo:{dir:out,size:viewport}}:{})})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
p.setDefaultTimeout(28000)
await p.addInitScript(monitorRoom,record)
// Inspect the real audio graph, including the destination shared by the
// background instruments. No access to the user's audio devices.
await p.addInitScript(()=>{
  const next=new WeakMap(),connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(node,...args){
    next.set(this,node)
    return connect.call(this,node,...args)
  }
  window.impacts=[]
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    const shelf=next.get(this)
    if(shelf?.type==='lowshelf'){
      const filter=next.get(shelf),pan=next.get(filter),gain=next.get(pan)
      window.impacts.push({rate:this.playbackRate.value,bass:shelf.gain.value,level:gain.gain.value,cutoff:filter.frequency.value})
    }
    return start.apply(this,args)
  }
  const play=OscillatorNode.prototype.start
  OscillatorNode.prototype.start=function(...args){
    if(this.frequency.value===55)window.score=next.get(next.get(this)).gain
    return play.apply(this,args)
  }
})
const url='http://127.0.0.1:'+(process.env.PORT||2050)
const snap=n=>p.screenshot({path:out+'/tread-'+n+'.jpg',quality:97})
try{
  await p.goto(url+'/?campaign=0&new=1&stats=edit')
  await campaignReady(p)
  await p.keyboard.down('Shift')
  await p.mouse.move(273,230)
  await p.keyboard.up('Shift')
  await p.mouse.wheel(0,-493)
  const sample=async selector=>p.waitForFunction(s=>{
    const node=[...document.querySelectorAll('#sounds .footfall')].find(e=>e.querySelector(s)&&Number(e.style.opacity)>.49)
    if(!node||node.getBoundingClientRect().top<80)return
    return node.getAttribute('aria-hidden')==='true'&&!node.textContent.trim()&&getComputedStyle(node).pointerEvents==='none'
  },selector)
  // A loud landing can be one of the first six impacts. Sample the same
  // walk concurrently, even when recording a frame is slow.
  await Promise.all([
    sample('.landed:first-child').then(()=>snap('left')),
    sample('.landed:last-child').then(()=>snap('right')),
    p.waitForFunction(()=>window.impacts.length>=6&&window.score?.value<.88),
    p.waitForFunction(()=>{
      for(const el of document.querySelectorAll('.footfall')){
        if(el.getBoundingClientRect().x>450)window.peak=Math.max(window.peak||0,Number(el.style.opacity))
      }
      return window.peak>.78
    }).then(()=>snap('near'))
  ])
  if(record)await p.waitForTimeout(13600)
  await p.keyboard.press('p')
  await p.locator('[data-actor=dad]').click()
  await p.locator('[data-tab="1"]').click()
  const slider=p.locator('[data-field=tread]')
  const dad=Number(await slider.inputValue())
  await p.locator('[data-actor=mom]').click()
  assert.ok(Number(await slider.inputValue())<dad)
  await p.locator('[data-actor=dad]').click()
  await slider.fill('12')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.people.dad.tuning?.tread===12)
  await snap('tune')
  await p.locator('[data-sheet=reset]').click()
  assert.equal(Number(await slider.inputValue()),dad)
  await p.keyboard.press('Escape')
  const hits=await p.evaluate(()=>window.impacts)
  const levels=hits.map(x=>x.level)
  assert.ok(Math.max(...levels)>Math.min(...levels)*1.4)
  assert.ok(hits.some(x=>x.bass>0)&&hits.some(x=>x.rate<1))
  await p.waitForFunction(()=>!document.querySelector('.footfall')&&window.score.value>.93)
  await snap('quiet')
  assert.deepEqual(errors,[])
  console.log('PASS alternating contacts, quiet floor, score recovery, per-person weight and reset',hits.length,Math.min(...levels),Math.max(...levels))
}catch(e){
  await snap('error')
  console.error(errors,await p.evaluate(()=>[window.impacts?.slice(-3),window.score?.value,window.peak]))
  throw e
}finally{
  try{
    if(record){
      const clip=p.video()
      const audio=await p.evaluate(()=>window.finishMix?.())
      await p.context().close()
      if(audio)await writeFile(out+'/tread-audio.webm',Buffer.from(audio,'base64'))
      await clip.saveAs(out+'/tread-scene.webm')
    }
  }finally{await browser.close()}
}
