// Render small product cards from the same WebGL meshes as the studio.
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {closet,ensemble} from './clothes.js'
const dir=new URL('./wear/',import.meta.url)
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({viewport:{width:960,height:960}})
 const errors=[]
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-1100))}})
 await p.goto('http://127.0.0.1:2051/?thumb')
 await p.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {initial}=await import('/studio/schema.js')
   document.body.innerHTML='<canvas style="width:960px;height:960px"></canvas>'
   const canvas=document.querySelector('canvas')
   const view=await createView(canvas)
   let inner=false
   window.renderSlot=async(slot,parts)=>{
     const data=initial()
     Object.assign(data.parts,parts)
     data.parts.hair=slot==='set'?'game':'none'
     await view.apply(data)
     if(inner!==(slot==='lining')){inner=!inner;view.coat()}
     view.frame('front',true)
     view.frame(slot==='boots'?'feet':slot==='trousers'||slot==='set'?'full':'torso',true)
     view.draw()
     const piece=document.createElement('canvas')
     piece.width=320;piece.height=270
     const box=slot==='set'?[0,33,960,810]:slot==='boots'?[24,145,912,769]:slot==='trousers'?[268,455,424,358]:[122,225,716,604]
     piece.getContext('2d').drawImage(canvas,...box,0,0,320,270)
     return piece.toDataURL('image/webp',.935).split(',')[1]
   }
 })
 for(const [slot,items] of Object.entries({...closet,set:closet.jacket})){
   for(const id of Object.keys(items)){
     if(process.argv.length>2&&!process.argv.slice(2).includes(id))continue
     const raw=await p.evaluate(([slot,recipe])=>window.renderSlot(slot,recipe),[slot,slot==='set'?ensemble(id):{[slot]:id}])
     if(errors.length)throw Error('Shader compilation failed')
     await writeFile(new URL((slot==='set'?'set':'')+id+'.webp',dir),Buffer.from(raw,'base64'))
   }
   console.log(slot,Object.keys(items).length)
 }
}finally{await browser.close()}
