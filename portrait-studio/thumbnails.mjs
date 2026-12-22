import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:512,height:512}})
p.on('pageerror',e=>console.error(e))
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,900))})
try{
 await p.goto('http://127.0.0.1:2051/?thumb')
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
      view.frame('left',true)
      view.frame('face',true)
      view.draw()
      return view.snapshot()
   }
   window.styles=Object.keys(resources.hair)
 })
 for(const id of await p.evaluate(()=>window.styles)){
   const result=await p.evaluate(key=>window.thumb(key),id)
   writeFileSync('E:/temp/Pineveil/Studio/'+id+'.webp',Buffer.from(result.split(',')[1],'base64'))
 }
}finally{await browser.close()}
