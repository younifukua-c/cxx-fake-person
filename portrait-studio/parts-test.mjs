import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {resources,defaultParts} from './schema.js'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1190,height:800}})
const errors=[],out=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const click=q=>page.locator(q).first().click()
const sleep=ms=>page.waitForTimeout(ms)
try{
 await page.goto('http://127.0.0.1:2051/')
 await page.waitForSelector('body[data-ready=true]')
 await click('#freeze')
 await page.evaluate(()=>{
   const canvas=document.getElementById('portrait')
   const off=document.createElement('canvas')
   off.width=canvas.width;off.height=canvas.height
   const ctx=off.getContext('2d',{willReadFrequently:true})
   window.signature=async()=>{
     for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
     ctx.clearRect(0,0,off.width,off.height)
     ctx.drawImage(canvas,0,0)
     const px=new Uint32Array(ctx.getImageData(0,0,off.width,off.height).data.buffer)
     let h=2166136261
     for(const v of px)h=Math.imul(h^v,16777619)
     return h>>>0
   }
 })
 for(const [group,i] of Object.entries({hair:3,beard:3,skin:4,pigment:4,texture:4,iris:1,gender:0})){
   await click('#tabs [data-id="'+i+'"]')
   await sleep(430)
   if(group==='hair')await click('[aria-label="展开全部发型"]')
   if(group==='beard'){
     await page.getByRole('button',{name:'胡须',exact:true}).click()
     await sleep(450)
   }
   const signatures=new Set()
   for(const id of Object.keys(resources[group])){
     const q='button[data-id="'+id+'"]'
     // The startup hair is still in the four-entry in-memory cache.
     const response=id.startsWith('Hair_')&&id!==defaultParts.hair?page.waitForResponse(r=>r.url().endsWith('/'+id+'.strand'),{timeout:10000}):null
     await page.evaluate(q=>document.querySelector(q).click(),q)
     if(response)await (await response).finished()
     const res=await page.evaluate(async({q,group})=>{
       const hash=await window.signature()
       return {hash,on:document.querySelector(q).classList.contains('on'),id:JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.parts[group]}
     },{q,group})
     assert.ok(res.on);assert.equal(res.id,id)
     signatures.add(res.hash);out.push({...res,group})
   }
   assert.equal(signatures.size,Object.keys(resources[group]).length,group+' duplicate output')
   console.log(group,signatures.size,'distinct previews')
 }
 await writeFile('E:/temp/Pineveil/Studio/parts.json',JSON.stringify(out,null,2))
 await click('#reset')
 await click('#tabs [data-id="1"]');await sleep(460)
 const slider=page.locator('#s-browGap')
 await slider.scrollIntoViewIfNeeded()
 const {x,y,width,height}=await slider.boundingBox()
 await page.mouse.move(x+width/2,y+height/2);await page.mouse.down()
 await page.mouse.move(x+width-2,y+height/2,{steps:5});await page.mouse.up()
 assert.equal(await slider.inputValue(),'100')
 await slider.dblclick()
 assert.equal(await slider.inputValue(),'0')
 assert.deepEqual(errors,[])
 console.log('PASS',out.length,'choices and pointer drag/reset')
}finally{await browser.close()}
