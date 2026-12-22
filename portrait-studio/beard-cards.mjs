import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
import {beardNames} from './beards.js'
import {eyeLooks,lipLooks} from './features.js'

const browser=await chromium.launch({channel:'chrome',headless:true})
const dir='E:/temp/Pineveil/Studio/'
const p=await browser.newPage({viewport:{width:900,height:680}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))})
try{
 await p.goto('http://127.0.0.1:2051/?thumb')
 await p.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {initial}=await import('/studio/schema.js')
   const canvas=document.querySelector('#portrait')
   document.body.replaceChildren(canvas)
   canvas.style.cssText='width:900px;height:680px'
   const view=await createView(canvas)
   const sheet=document.createElement('canvas')
   sheet.width=1080;sheet.height=6*204
   const ctx=sheet.getContext('2d')
   const thumb=document.createElement('canvas')
   thumb.width=270;thumb.height=204
   window.frame=async(id,framing,values={},index)=>{
     const data=initial()
     data.parts.beard=id
     Object.assign(data.values,values)
     await view.apply(data)
     view.frame(framing,true)
     const url=view.snapshot()
     if(index===undefined)return url
     const cx=thumb.getContext('2d')
     cx.fillStyle='#232930';cx.fillRect(0,0,270,204)
     cx.drawImage(canvas,0,0,270,204)
     ctx.drawImage(thumb,index%4*270,Math.floor(index/4)*204)
     return thumb.toDataURL('image/webp',.94)
   }
   window.sheet=()=>sheet.toDataURL('image/jpeg',.94)
 })
 const bytes=url=>Buffer.from(url.split(',')[1],'base64')
 for(const [index,id] of Object.keys(beardNames).entries()){
   const card=await p.evaluate(([id,i])=>window.frame(id,'beardCard',{},i),[id,index])
   if(errors.length)throw Error(errors[0])
   if(process.argv.includes('--publish'))await writeFile(new URL('./wear/beard'+id+'.webp',import.meta.url),bytes(card))
 }
 await writeFile(dir+'beards.jpg',bytes(await p.evaluate(()=>window.sheet())))
 const looks={...eyeLooks['雨夜'],...lipLooks['似笑']}
 for(const [key,id,shot,values] of [
   ['patrol','patrol','beard',looks],['profile','woods','left',looks],
   ['eyes','patrol','eyes',looks],['mouth','clean','mouth',looks],['full','patrol','face',looks]
 ]){
   const url=await p.evaluate(args=>window.frame(...args),[id,shot,values])
   await writeFile(dir+'cut-'+key+'.webp',bytes(url))
 }
 if(errors.length)throw Error(errors[0])
 console.log('WebGL cards',Object.keys(beardNames).length)
}finally{await browser.close()}
