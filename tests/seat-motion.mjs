import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'

// Advance the real day-one schedule offscreen. Take the same views even on
// machines where the browser cannot sustain the game's requested frame rate.
const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio/furniture'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const page=await browser.newPage()
  const faults=[]
  page.on('pageerror',e=>faults.push(e.message))
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
  const shots=await page.evaluate(async()=>{
    const {newHousehold}=await import('/src/core/household.js')
    const {handling}=await import('/src/core/handling.js')
    const {picture}=await import('/src/render/illustration.js')
    const canvas=document.createElement('canvas')
    const draw=await picture(canvas),world=newHousehold(0,true),props=handling(world)
    const dad=world.people.dad.person
    const sheet=document.createElement('canvas'),c=sheet.getContext('2d')
    const width=350,height=345,columns=4
    const frames=[1,7.1,7.25,7.5,7.8,8.1,8.35,8.65,17.9,18.8,19.45,20.65,21.2,21.7,47.5,48.5,49.7,50.45,51.15,51.6,52,52.35,52.6,53.3]
    sheet.width=columns*width
    sheet.height=Math.ceil(frames.length/columns)*height
    const samples=[]
    let time=0,previous=-1
    for(const [i,t] of frames.entries()){
      while(time<t-1e-6){
        const dt=Math.min(.05,t-time)
        world.tick(dt);props.tick(dt)
        time+=dt
        if(time<t-.32||time<t-1e-6&&time-previous<.09)continue
        const scale=1.45
        draw({scale,x:836-dad.x*scale,y:470-(dad.y-93)*scale},time,world.all,world.events.facts,props)
        previous=time
      }
      const x=i%columns*width,y=Math.floor(i/columns)*height
      c.drawImage(canvas,836-width/2,470-height/2,width,height,x,y,width,height)
      c.fillStyle='#000b';c.fillRect(x,y,120,21)
      c.fillStyle='#fff';c.font='14px monospace'
      c.fillText(t.toFixed(2)+'  '+Math.round(dad.x)+','+Math.round(dad.y),x+4,y+15)
      samples.push({t,seat:dad.gait.seat,walking:dad.walking})
    }
    return {jpeg:sheet.toDataURL('image/jpeg',.94).split(',')[1],samples}
  })
  await writeFile(output+'/seat-motion.jpg',Buffer.from(shots.jpeg,'base64'))
  assert.equal(shots.samples[0].seat,1)
  assert.ok(shots.samples.some(s=>s.walking&&s.seat===0))
  assert.ok(shots.samples.at(-1).seat>.95)
  assert.deepEqual(faults,[])
  console.log('PASS full fireside circuit, '+shots.samples.length+' frames')
}finally{await browser.close()}
