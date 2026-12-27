import {campaignReady} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/CourtyardEarth'
const tag=process.argv[2]||'after'
await mkdir(out,{recursive:true})
if(process.platform==='win32')Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/chrome']})
try{
  const p=await browser.newPage({viewport:{width:W,height:H}})
  const errors=[]
  const oldPaving=[]
  p.on('request',req=>{if(req.url().includes('/art/estate/road-'))oldPaving.push(req.url())})
  p.on('pageerror',err=>errors.push(err.message))
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,800))})
  p.setDefaultTimeout(180000)
  await p.route('**/src/vigil.js*',async r=>{
    const res=await r.fetch()
    await r.fulfill({response:res,body:await res.text()+
      '\nwindow.court={room,person:()=>actor.person,light:minute=>{run.minute=minute}}'})
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await p.waitForSelector('canvas[data-world=estate]')
  await campaignReady(p)
  await p.keyboard.press('Home')
  await p.waitForTimeout(420)
  const f=await p.evaluate(()=>window.court.room.frame().hall)
  await p.mouse.dblclick(f.x+1870*f.scale,f.y+925*f.scale)
  await p.mouse.move(18,356)
  await p.waitForFunction(()=>court.person().zone==='yard'&&!court.person().walking,null,{timeout:60000})
  for(const [name,x,y,k,minute] of [['night',763,366,1.02,1330],['ground',840,468,1.8,1330],['day',763,366,1.02,900]]){
    await p.evaluate(([x,y,k,minute,w,h])=>{
      const {room,light}=window.court
      light(minute)
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(w/2-f.x-x*k,h/2-f.y-y*k)
    },[x,y,k,minute,W,H])
    await p.waitForTimeout(480)
    await p.screenshot({path:out+'/'+tag+'-'+name+'.jpg',quality:97})
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(oldPaving,[],'the courtyard must not load the old tile maps')
  console.log('PASS walk into courtyard, night, ground, day')
}finally{await browser.close()}
