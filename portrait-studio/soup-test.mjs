import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const out=process.env.INSPECTION_OUTPUT
for(const dir of [out,process.env.TEMP])assert.match(dir??'',/^E:[/\\]/i)
await mkdir(out,{recursive:true})
const record=process.argv.includes('--record')
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
let encoder
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
  if(record){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg',
      '-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-threads','2',
      '-movflags','+faststart',out+'/soup.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    await page.exposeFunction('frame',jpeg=>new Promise((resolve,reject)=>
      encoder.stdin.write(Buffer.from(jpeg,'base64'),error=>error?reject(error):resolve())))
  }
  const {photo,trace,peak,exchanges,served,drank}=await page.evaluate(async record=>{
    const {newHousehold}=await import('/src/core/household.js')
    const {handling}=await import('/src/core/handling.js')
    const {stops,feet}=await import('/src/core/room.js')
    const {picture}=await import('/src/render/illustration.js')
    const canvas=document.createElement('canvas'),draw=await picture(canvas)
    function surface(w,h){
      const c=document.createElement('canvas')
      c.width=w;c.height=h
      return c.getContext('2d')
    }
    const film=surface(864,576),cards=surface(1200,900)
    const jpeg=c=>c.canvas.toDataURL('image/jpeg',.96).split(',')[1]
    const trace=[],peak=[0,0],exchanges=[0,0]
    let count=0,served=false,drank=false,after=0
    const world=newHousehold(0,true),p=world.player.person
    let cameraX=p.x,cameraY=feet(p)
    if(world.all.some(h=>h.traits.length))throw Error('Unexpected anomaly in handoff')
    const props=handling(world,id=>{if(id==='served')served=true})
    world.player.go(stops.mother,props.deliver)
    const center=h=>[h.x+(h.palms[0][0]+h.palms[1][0])/2,feet(h)+(h.palms[0][1]+h.palms[1][1])/2]
    for(let i=0;i<1100;i++){
      world.tick(.05);props.tick(.05)
      const r=props.pass?.partner.person??world.people.gu.person
      if(served)after++
      // 远处的下一位接碗者不应把跟拍镜头拉离当前持碗者。
      const dx=r.x-p.x,dy=feet(r)-feet(p)
      const near=Math.min(1,Math.max(0,(385-Math.hypot(dx,dy))/200))
      const share=near*near*(3-2*near)*.5
      cameraX+=(p.x+dx*share-cameraX)*.28
      cameraY+=(feet(p)+dy*share-cameraY)*.28
      const x=cameraX,y=cameraY-140
      const scale=2
      draw({scale,x:836-x*scale,y:470-y*scale},i/20,world.all,world.events.facts,props)
      if(record){
        film.drawImage(canvas,404,182,864,576,0,0,864,576)
        await window.frame(jpeg(film))
      }
      if(props.pass?.t){
        const {t,pickup}=props.pass
        const a=center(p),b=center(r),k=props.soup.blend
        const d=Math.hypot(a[0]-b[0],a[1]-b[1])
        if(k>.1&&k<.9){
          const index=pickup?0:1
          peak[index]=Math.max(peak[index],d)
          exchanges[index]++
        }
        trace.push({i,pickup,t,owner:props.soup.owner,blend:k,d,a,b})
        if(count<6&&pickup===(count<3)&&t>=[.46,pickup?.88:.98,1.33][count%3]){
          cards.drawImage(canvas,636,320,400,300,(count%3)*400,Math.floor(count/3)*300,400,300)
          count++
        }
      }
      if(served&&[4,30,80].includes(after)){
        cards.drawImage(canvas,780,188,400,300,(count%3)*400,600,400,300)
        count++
      }
      if(served&&!props.soup.owner){drank=true;break}
    }
    return {photo:jpeg(cards),trace,peak,exchanges,served,drank}
  },record)
  if(encoder){
    const done=once(encoder,'close')
    encoder.stdin.end()
    assert.equal((await done)[0],0)
  }
  await writeFile(out+'/soup.jpg',Buffer.from(photo,'base64'))
  await writeFile(out+'/soup.json',JSON.stringify({peak,exchanges,trace},null,2))
  assert.deepEqual(errors,[])
  assert.ok(served&&drank)
  assert.ok(exchanges.every(n=>n>=3))
  assert.ok(peak.every(d=>d<1),JSON.stringify(peak))
  console.log('PASS',trace.length,'exchange frames, peak projected offsets',peak)
}finally{
  if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end()
  await browser.close()
}
