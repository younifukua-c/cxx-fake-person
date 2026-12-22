import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {writeFile} from 'node:fs/promises'
import {initial,validate} from './schema.js'
import {pieces,slots,noAccessories,accessoriesFor,finishes,jewelrySets} from './ornaments.js'

const dir='E:/temp/Pineveil/Studio/'
const old=initial()
Object.assign(old.parts,{jacket:'mariner',boots:'suede'})
const legacy=structuredClone(old)
legacy.format='pineveil.gu.studio/4'
for(const key in noAccessories)delete legacy.parts[key]
assert.deepEqual(validate(legacy),old)
assert.throws(()=>validate({...old,parts:{...old.parts,ear_right:'invalid'}}))

const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900}})
const issues=[],rows=[]
p.setDefaultTimeout(15000)
p.on('pageerror',e=>issues.push(e.message))
p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,560))})
p.on('response',r=>{if(r.status()>=400)issues.push(r.url())})
const click=q=>p.click(q)
const wait=()=>p.waitForTimeout(420)
const snap=name=>p.screenshot({path:dir+'jewel-'+name+'.jpg',quality:94})
const parts=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.parts)
const tab=async k=>{
 await click('[data-category="'+k+'"]');await wait()
 await p.waitForFunction(()=>[...document.querySelectorAll('.jewels img')].every(i=>i.naturalWidth>0))
}
const pick=id=>click('[data-piece="'+id+'"]')
const pixel=()=>p.evaluate(async()=>{
 for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
 const canvas=document.querySelector('#portrait'),c=document.createElement('canvas')
 c.width=canvas.width;c.height=canvas.height
 const ctx=c.getContext('2d')
 ctx.drawImage(canvas,0,0)
 const a=ctx.getImageData(0,0,c.width,c.height).data
 let hash=2166136261,changed=0
 for(let i=0;i<a.length;i+=4){
   if(window.base&&Math.max(...[0,1,2,3].map(j=>Math.abs(a[i+j]-window.base[i+j])))>=4)changed++
   hash=Math.imul(hash^a[i],16777619)
   hash=Math.imul(hash^a[i+1],16777619)
   hash=Math.imul(hash^a[i+2],16777619)
 }
 window.base??=a
 return {hash:hash>>>0,changed}
})
const baseline=async()=>{await p.evaluate(()=>{window.base=null});return (await pixel()).hash}
try{
 await p.goto('http://127.0.0.1:2051/?view=accessories')
 await p.waitForSelector('body[data-ready=true]');await click('#freeze')
 for(const [kind,items] of Object.entries({...pieces,suite:jewelrySets})){
   await tab(kind)
   const base=await baseline(),seen=new Set()
   for(const id of Object.keys(items)){
     const before=await parts()
     await pick(id)
     const recipe=kind==='suite'?accessoriesFor(id):Object.fromEntries(slots(kind,'both').map(k=>[k,id]))
     assert.deepEqual(await parts(),{...before,...recipe})
     const delta=await pixel()
     seen.add(delta.hash)
     rows.push({kind,id,...delta})
     if(['prism','teardrop','orbit','crest','round','cat','beaded','pair','frost','night','dusk'].includes(id))await snap(id)
   }
   console.log(kind,seen.size,'unique renders',rows.filter(r=>r.kind===kind&&r.changed===0).map(r=>r.id))
   await click('#clear')
   assert.equal((await pixel()).hash,base,kind+' reset')
   assert.equal(seen.size,Object.keys(items).length,kind)
 }
 await tab('ear')
 await click('[data-side="left"]');await wait();await pick('lotus')
 await click('[data-side="right"]');await wait();await pick('teardrop')
 const worn=await parts()
 assert.equal(worn.ear_left,'lotus');assert.equal(worn.ear_right,'teardrop')
 await click('#undo');assert.equal((await parts()).ear_right,'none')
 await click('#redo');assert.deepEqual(await parts(),worn)
 await tab('cuff');await pick('duet')
 await snap('stack')
 for(const [key,options] of Object.entries(finishes)){
   if(key==='lens'){await tab('specs');await pick('aviator')}
   await baseline()
   const seen=new Set()
   for(const id of Object.keys(options)){
     await click('[data-finish="'+key+'"][data-tone="'+id+'"]')
     assert.equal((await parts())[key],id)
     const delta=await pixel()
     rows.push({kind:key,id,...delta})
     seen.add(delta.hash)
   }
   console.log(key,seen.size,'unique renders')
   assert.equal(seen.size,Object.keys(options).length,key)
 }
 await click('#tabs [data-id="6"]')
 for(const id of ['earY','earSize','earFlare','lobe']){
   await p.fill('#n-'+id,'53');await p.press('#n-'+id,'Enter')
 }
 await wait();await snap('morph')
 await click('#tabs [data-id="9"]');await tab('suite');await pick('summer')
 const selected=await parts()
 await p.reload();await p.waitForSelector('body[data-ready=true]')
 assert.deepEqual(await parts(),selected)
 await tab('suite');await snap('saved')
 await p.setViewportSize({width:1130,height:745});await tab('ear');await snap('compact')
 assert.deepEqual(rows.filter(r=>Object.hasOwn(pieces,r.kind)||r.kind==='suite').filter(r=>r.changed===0),[])
 assert.deepEqual(issues,[])
 console.log('PASS',rows.length,'jewelry styles, sets, finishes, independent sides, v4, reset, undo/redo and reload')
}catch(e){console.log(issues);await snap('failure');throw e}
finally{
 await writeFile(dir+'accessories.json',JSON.stringify(rows,null,2))
 await browser.close()
}
