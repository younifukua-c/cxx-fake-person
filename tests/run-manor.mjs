import {campaignReady} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {W,H} from '../src/render/lens.js'
import {runCost} from '../src/core/nature.js'
import {tenMetres,recoverAt} from '../src/core/exertion.js'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/WalkSpace'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/run-chrome']})
const p=await browser.newPage({viewport:{width:1536,height:864}})
const errors=[]
p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
p.on('response',res=>{if(res.status()>=400)console.error(res.status(),res.url())})
p.on('console',e=>{if(e.type()==='error')console.error(e.text().slice(0,300))})
p.on('requestfailed',r=>console.error(r.url(),r.failure()))
p.setDefaultTimeout(120000)
try{
  // Only the initial energy of the last trip is set by the fixture.
  await p.route('**/src/vigil.js*',async route=>{
    const res=await route.fetch()
    await route.fulfill({response:res,body:await res.text()+
      '\nwindow.lowReserve=(value=1.55)=>{run.people[actor.person.id].energy=value};'+
      'window.readWalk=()=>{const p=actor.person;return {x:p.x,y:p.y,zone:p.zone,goal:p.goal,running:p.running,speed:p.speed,walking:p.walking,nature:p.nature,energy:run.people[p.id].energy,frame:room.frame(),pace:p.pace,unpaid:p.runTravel,rest:p.recovery,wind:p.wind}}'})
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await p.waitForSelector('canvas[data-world=estate]').catch(async e=>{
    console.log(await p.evaluate(()=>[document.querySelector('canvas')?.outerHTML.slice(0,250),
      document.body.innerText.slice(0,200),performance.getEntriesByType('resource').slice(-3).map(r=>r.name)]))
    throw e
  })
  await campaignReady(p)
  const read=()=>p.evaluate(()=>window.readWalk())
  const shot=name=>p.screenshot({path:out+'/walk-'+name+'.jpg',quality:93})
  const click=async(x,y,count=1)=>{
    const {hall}= (await read()).frame
    const b=await p.locator('#stage').boundingBox()
    await p.mouse.click(b.x+(hall.x+x*hall.scale)*b.width/W,b.y+(hall.y+y*hall.scale)*b.height/H,{clickCount:count})
  }
  await p.keyboard.press('Home')
  await p.waitForTimeout(350)
  const start=await read()
  await click(1870,925,2)
  const first=await read()
  console.log('first',first.zone,first.running,first.goal,first.energy,start.energy)
  assert.ok(first.running)
  const cost=runCost(start)
  const paid=m=>Math.abs(m.energy-start.energy+cost*(m.pace-start.pace-(m.unpaid||0))/tenMetres)<.25
  assert.ok(paid(first))
  await p.waitForFunction(()=>readWalk().zone==='yard'&&readWalk().speed>240)
  const run=await read()
  console.log('outside',run.running,run.speed,run.energy)
  assert.ok(run.running)
  assert.equal(run.frame.hall.scale,start.frame.hall.scale)
  assert.ok(paid(run)&&run.energy<start.energy)
  await shot('running')
  await p.waitForFunction(()=>!readWalk().walking)
  const arrived=await read()
  assert.ok(paid(arrived))
  assert.ok(!arrived.running&&Math.hypot(arrived.x-846,arrived.y-487)<2)
  await click(1588,940)
  await p.waitForFunction(()=>readWalk().speed>100)
  const walk=await read()
  assert.ok(!walk.running)
  await click(1956,920,2)
  assert.ok((await read()).running)
  await click(1638,913)
  assert.ok(!(await read()).running)
  await p.waitForFunction(()=>!readWalk().walking)
  await shot('home')
  if(process.argv.includes('--steps')){
    await p.keyboard.press('r')
    await p.waitForTimeout(450)
    await p.evaluate(({W,H})=>{
      const stage=document.querySelector('#stage'),c=document.createElement('canvas')
      c.width=c.height=356
      const ctx=c.getContext('2d')
      window.framesOfRun=[]
      let last=0
      const frame=t=>{
        const m=window.readWalk(),f=m.frame.hall
        if(m.walking&&m.running&&m.speed>120&&t-last>40){
          const x=(f.x+(m.x+1024)*f.scale)*stage.width/W
          const y=(f.y+(m.y+438-96)*f.scale)*stage.height/H
          const size=306*f.scale*stage.width/W
          ctx.drawImage(stage,x-size/2,y-size/2,size,size,0,0,c.width,c.height)
          framesOfRun.push(c.toDataURL('image/jpeg',.96).split(',')[1])
          last=t
        }
        if(!window.doneWithRun)requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    },{W,H})
    await click(1940,920,2)
    await p.waitForFunction(()=>!readWalk().walking)
    const samples=await p.evaluate(()=>{window.doneWithRun=true;return framesOfRun})
    console.log('sampled steps',samples.length)
    for(const [i,frame] of samples.entries())await writeFile(out+'/stride-'+String(i).padStart(3,'0')+'.jpg',Buffer.from(frame,'base64'))
    await p.keyboard.press('Home')
    await p.waitForTimeout(350)
    await click(1638,913)
    await p.waitForFunction(()=>!readWalk().walking)
  }
  await p.evaluate(()=>lowReserve())
  await click(1945,922,2)
  await p.waitForFunction(()=>readWalk().walking&&readWalk().energy>1.55)
  assert.ok(!(await read()).running)
  await p.evaluate(()=>lowReserve(1))
  await p.waitForFunction(()=>readWalk().rest?.weight===1)
  const seated=await read()
  assert.ok(!seated.walking&&!seated.running&&seated.wind>.7)
  await click(1830,944,2)
  await p.keyboard.press('r')
  await p.waitForTimeout(600)
  await shot('rest')
  const locked=await read()
  assert.deepEqual([locked.x,locked.y,locked.goal],[seated.x,seated.y,null])
  assert.ok(locked.energy>seated.energy)
  await p.waitForFunction(()=>!readWalk().rest)
  const rested=await read()
  assert.ok(rested.energy>=recoverAt&&!rested.walking)
  await p.keyboard.press('Home')
  await p.waitForTimeout(450)
  await click(1845,925)
  await p.waitForFunction(()=>readWalk().walking)
  await shot('tired')
  assert.deepEqual(errors,[])
  console.log('PASS door, distance, redirect, fatigue, lock and recovery',seated.energy,locked.energy,rested.energy)
}finally{await browser.close()}
