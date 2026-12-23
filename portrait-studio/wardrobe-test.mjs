import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {writeFile} from 'node:fs/promises'
import {closet,ensemble,originals} from './clothes.js'
const root='E:/temp/Pineveil/Studio/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1500,height:920}})
p.setDefaultTimeout(15000)
const errors=[],samples=[]
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const snap=async name=>p.screenshot({path:root+'wear-'+name+'.jpg',quality:95})
const wait=()=>p.waitForTimeout(440)
const click=q=>p.click(q)
const parts=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.parts)
const shot=()=>p.evaluate(async()=>{
 for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
 const c=document.querySelector('#portrait'),o=document.createElement('canvas')
 o.width=280;o.height=240
 const ctx=o.getContext('2d')
 ctx.drawImage(c,0,0,o.width,o.height)
 const data=new Uint32Array(ctx.getImageData(0,0,o.width,o.height).data.buffer)
 let h=2166136261
 for(const x of data)h=Math.imul(h^x,16777619)
 if(!data.some(v=>v))throw Error('角色画布为空')
 return h>>>0
})
try{
 await p.goto('http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051)+'/?view=wardrobe')
 await p.waitForSelector('body[data-ready=true]');await click('#freeze')
 for(const [slot,list] of Object.entries({set:closet.jacket,...closet})){
   await click('[data-slot="'+slot+'"]');await wait()
   await p.waitForFunction(()=>Array.from(document.querySelectorAll('.outfits img')).every(img=>img.naturalWidth>0))
   const seen=new Set()
   for(const id of Object.keys(list)){
     const prev=await parts()
     await click('[data-wear="'+id+'"]')
     const recipe=slot==='set'?ensemble(id):{[slot]:id}
     assert.deepEqual(await parts(),{...prev,...recipe})
     const image=await shot()
     samples.push({group:slot,id,hash:image})
     seen.add(image)
     if(slot==='set'&&['rescue','nordic','mariner'].includes(id)||slot==='jacket'&&['alpine','racer','denim','mariner'].includes(id)||id==='flannel')await snap(slot+'-'+id)
   }
   console.log(slot,seen.size,'different images')
   assert.equal(seen.size,Object.keys(list).length)
 }
 const before=await parts()
 await click('#clear')
 assert.deepEqual(await parts(),{...before,...originals})
 await click('#undo');assert.deepEqual(await parts(),before)
 await click('#redo');assert.deepEqual(await parts(),{...before,...originals})
 await click('[data-slot=set]');await click('[data-wear=nordic]');await wait()
 await click('[data-choice=back]');await wait();await snap('back')
 await click('[data-choice=side]');await wait();await snap('side')
 await click('#fit');await wait();await click('[data-id="8"]');await wait()
 assert.equal(await p.getAttribute('#fit','aria-pressed'),'false')
 await click('[data-slot=jacket]');await click('[data-wear=rescue]');await wait()
 await snap('wardrobe')
 await click('#coat');await wait();await snap('uncoat')
 await click('#coat');await wait()
 const current=await parts()
 await p.reload();await p.waitForSelector('body[data-ready=true]')
 assert.deepEqual(await parts(),current)
 await p.setViewportSize({width:1160,height:740});await wait();await snap('small')
 assert.deepEqual(errors,[])
 await writeFile(root+'wardrobe.json',JSON.stringify(samples,null,2))
 console.log('PASS wardrobe, inner layer, training, reset, undo, redo, reload')
} catch(e){await snap('failure');console.log(errors);throw e}
finally{await browser.close()}
