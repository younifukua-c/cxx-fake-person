import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const out=process.env.INSPECTION_OUTPUT
assert.match(out??'',/^E:[/\\]/i)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const record=process.argv.includes('--record')
const full=record&&!process.argv.includes('--highlights')
let encoder
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
  if(record){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg','-i','pipe:0',
      '-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-threads','2','-movflags','+faststart',out+(full?'/fireside-full.mp4':'/fireside.mp4')],
      {windowsHide:true,stdio:['pipe','ignore','inherit']})
    await page.exposeFunction('frame',data=>new Promise((resolve,reject)=>
      encoder.stdin.write(Buffer.from(data,'base64'),err=>err?reject(err):resolve())))
  }
  const sheet=await page.evaluate(async({record,full})=>{
    const {newHousehold}=await import('/src/core/household.js')
    const {handling}=await import('/src/core/handling.js')
    const {picture}=await import('/src/render/illustration.js')
    const canvas=document.createElement('canvas'),draw=await picture(canvas)
    const world=newHousehold(0,true),props=handling(world),dad=world.people.dad.person
    const film=document.createElement('canvas'),clip=film.getContext('2d')
    film.width=864;film.height=576
    const cards=document.createElement('canvas'),ctx=cards.getContext('2d')
    cards.width=1152;cards.height=600
    const shots=[20,142,145,147,158,1047]
    for(let i=1;i<=1070;i++){
      world.tick(.05);props.tick(.05)
      const show=full||i<=28||i>=124&&i<=180||i>=375&&i<=442||i>=996
      const index=shots.indexOf(i)
      if(!show&&!shots.some(n=>i<n&&i>=n-10))continue
      const scale=2.35
      draw({scale,x:836-dad.x*scale,y:470-(dad.y-93)*scale},i/20,world.all,world.events.facts,props)
      if(index>=0)ctx.drawImage(canvas,644,320,384,300,index%3*384,Math.floor(index/3)*300,384,300)
      if(record&&show){
        clip.drawImage(canvas,404,182,864,576,0,0,864,576)
        await window.frame(film.toDataURL('image/jpeg',.96).split(',')[1])
      }
    }
    if(dad.gait.seat<.95)throw Error('The schedule did not return to the seat')
    return cards.toDataURL('image/jpeg',.97).split(',')[1]
  },{record,full})
  if(record){
    const done=once(encoder,'close')
    encoder.stdin.end()
    assert.equal((await done)[0],0)
  }
  await writeFile(out+'/fireside.jpg',Buffer.from(sheet,'base64'))
  assert.deepEqual(errors,[])
}finally{
  if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end()
  await browser.close()
}
