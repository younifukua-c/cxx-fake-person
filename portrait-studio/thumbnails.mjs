import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:512,height:512}})
p.on('pageerror',e=>console.error(e))
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,900))})
try{
 const port=process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051
 await p.goto('http://127.0.0.1:'+port+'/?thumb')
 await p.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {initial,resources}=await import('/studio/schema.js')
   document.body.innerHTML='<canvas style="width:512px;height:512px"></canvas>'
   document.body.style='margin:0;display:block;background:#313e45'
   const view=await createView(document.querySelector('canvas'))
   window.thumb=async id=>{
      const data=initial()
      data.parts.hair=id
      await view.apply(data)
      view.frame('hair',true)
      view.frame('left',true)
      const front=view.snapshot()
      view.frame('rear',true)
      return [front,view.snapshot()]
   }
   window.styles=Object.keys(resources.hair)
 })
 for(const id of await p.evaluate(()=>window.styles)){
   const result=await p.evaluate(key=>window.thumb(key),id)
   for(const [i,data] of result.entries())writeFileSync('E:/temp/Pineveil/Studio/'+id+(i?'-back':'')+'.webp',Buffer.from(data.split(',')[1],'base64'))
 }
}finally{await browser.close()}
