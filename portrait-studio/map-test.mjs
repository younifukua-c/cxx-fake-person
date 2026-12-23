// Diagnostic PNGs only. These test upload size and actual GPU allocation,
// not the level of detail of the local MetaHuman download.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright-core'
import {readFile,unlink} from 'node:fs/promises'
import {createHash} from 'node:crypto'

assert.ok(process.env.TEMP.startsWith('E:'))
const browser=await chromium.launch({channel:'chrome',headless:true})
const probes=new Set()
try{
 const p=await browser.newPage({viewport:{width:1200,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-300))})
 await p.addInitScript(()=>{
   const gl=WebGL2RenderingContext.prototype
   const allocate=gl.texStorage2D,send=gl.texSubImage2D
   window.sizes=[];window.uploads=[]
   gl.texStorage2D=function(...args){
     allocate.apply(this,args)
     if(args[3]===args[4]&&args[3]>=4096)window.sizes.push(args[3])
   }
   gl.texSubImage2D=function(...args){
     send.apply(this,args)
     if(args.at(-1)?.naturalWidth>=4096)window.uploads.push(args.at(-1).naturalWidth)
   }
 })
 await p.goto('http://127.0.0.1:2052/?view=skin')
 await p.waitForSelector('body[data-ready=true]')
 await p.click('.map-library summary')
 for(const n of [4096,8192]){
   const expected=await p.evaluate(async n=>{
     const canvas=document.createElement('canvas')
     canvas.width=canvas.height=n
     const ctx=canvas.getContext('2d')
     ctx.fillStyle='rgb(128,128,255)';ctx.fillRect(0,0,n,n)
     // Unique nonce, so cleanup can never target an existing user texture.
     const pixels=ctx.createImageData(16,1)
     crypto.getRandomValues(pixels.data);ctx.putImageData(pixels,0,0)
     const png=await new Promise(r=>canvas.toBlob(r))
     canvas.width=canvas.height=1
     const files=new DataTransfer()
     files.items.add(new File([png],'diagnostic.png',{type:'image/png'}))
     const input=document.querySelector('[data-map=normal]')
     input.files=files.files
     input.dispatchEvent(new Event('change'))
     const bytes=await crypto.subtle.digest('SHA-256',await png.arrayBuffer())
     return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
   },n)
   probes.add(expected)
   await p.waitForFunction(n=>window.sizes.includes(n)&&window.uploads.includes(n),n,{timeout:60000})
   assert.equal(await p.textContent('[data-size-for=normal]'),n/1024+'K')
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.maps.normal),expected)
   assert.equal(await p.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError()),0)
   console.log('PASS diagnostic PNG decoded and uploaded at',n)
 }
 await p.click('[data-channel=normal][data-source=stock]')
 await p.waitForFunction(()=>document.querySelector('[data-size-for=normal]').textContent==='2K')
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 for(const id of probes){
   if(!/^[a-f0-9]{64}$/.test(id))continue
   const file='E:/temp/Pineveil/Studio/skins/'+id+'.png'
   const data=await readFile(file).catch(()=>null)
   if(data&&createHash('sha256').update(data).digest('hex')===id)await unlink(file)
 }
}
