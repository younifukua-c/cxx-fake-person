import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {readFile,unlink} from 'node:fs/promises'
import {study,castKeys} from './portraits.js'
import {allRegions,anatomyKeys} from './anatomy.js'
import {validate,zero} from './schema.js'

const legacy=study('mom')
legacy.format='pineveil.gu.studio/7'
legacy.parts.whiskers='pencil'
for(const key of anatomyKeys)delete legacy.values[key]
const updated=validate(legacy)
assert.deepEqual(updated.values,{...zero,...legacy.values,...allRegions(-100)})
assert.equal(updated.parts.whiskers,'pencil')
assert.throws(()=>validate({...study('dad'),values:legacy.values}))
const origin='http://127.0.0.1:2051/',dir='E:/temp/Pineveil/Studio/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900}})
p.setDefaultTimeout(22000)
const errors=[],records=[],label='library-'+Date.now()
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
// Test screenshots and card reads must never include personal documents.
await p.route(origin+'characters',async route=>{
 if(route.request().method()!=='GET')return route.continue()
 const list=await (await route.fetch()).json()
 await route.fulfill({json:list.filter(record=>records.includes(record.id))})
})
const click=s=>p.click(s)
const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
const ready=()=>p.waitForSelector('body[data-ready=true]')
const picked=()=>p.waitForSelector('#fork:enabled')
const choose=async key=>{await click('[data-record="'+key+'"]');await picked()}
const snap=async name=>{await p.waitForTimeout(480);await p.screenshot({path:dir+'library-'+name+'.jpg',quality:94})}
const closed=()=>p.waitForSelector('#stage > #portrait')
const read=async id=>(await p.request.get(origin+'characters/'+id)).json()
const cards=async()=>p.waitForFunction(()=>Array.from(document.querySelectorAll('.studies img')).every(img=>img.naturalWidth>0))
async function save(name){
 await click('#save');await p.fill('#rename',name);await click('#confirm')
 await p.waitForSelector('#savePanel',{state:'hidden'})
 const {id}=await draft()
 assert.ok(id);records.push(id)
 return read(id)
}
try{
 await p.goto(origin+'?view=library')
 await ready();await picked();await cards()
 assert.equal(await p.locator('#builtin button').count(),3)
 assert.equal(await p.evaluate(()=>new Set(Array.from(document.querySelectorAll('#builtin img'),i=>i.src)).size),3)
 const start=await draft()
 for(const key of castKeys){
   await choose(key)
   await snap(key)
   assert.equal(await p.textContent('#sitterName'),study(key).name)
   assert.deepEqual(await draft(),start)
   await click('#catalogViews [data-choice=full]');await snap(key+'-full')
 }
 await click('#catalogViews [data-choice=side]');await snap('side')
 await p.setViewportSize({width:390,height:844});await snap('phone')
 assert.ok(await p.evaluate(()=>document.querySelector('#files').scrollWidth<=document.querySelector('#files').clientWidth))
 await p.setViewportSize({width:1440,height:900})
 await p.keyboard.press('Escape');await closed()
 assert.deepEqual(await draft(),start)
 await click('#freeze');await click('#fit');await p.waitForSelector('#fit[aria-pressed=true]')
 await click('#library');await choose('mom');await click('#files .dismiss');await closed()
 assert.equal(await p.getAttribute('#fit','aria-pressed'),'true')
 assert.deepEqual(await draft(),start)
 const sample=study('mom')
 sample.name=label
 sample.parts.ear_left='prism'
 sample.parts.brow_right='bar'
 sample.fitting.ear_left.size=46
 sample.story={ops:[{insert:'试写',attributes:{bold:true}},{insert:'\n第二行\n'}]}
 await click('#library')
 await p.setInputFiles('#file',{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))})
 await closed()
 assert.equal(await p.getAttribute('#fit','aria-pressed'),'false')
 const original=await save(label)
 assert.deepEqual(validate(original),sample)
 assert.equal(await p.inputValue('#previewRole'),'mom')
 const opened=p.waitForEvent('popup')
 await click('#preview')
 const game=await opened
 await game.waitForSelector('body[data-orbit=true] #stage[data-sculpt="MH_ShenLan"]')
 assert.equal(await game.getAttribute('body','data-portrait'),records[0])
 await game.close()
 await click('#library');await choose(records[0]);await cards();await snap('saved')
 await click('#fork');await closed()
 const clone=await draft()
 assert.equal(clone.id,'')
 assert.deepEqual({...clone.data,story:clone.story,name:label},sample)
 await p.fill('#n-boneOrbit','73');await p.press('#n-boneOrbit','Enter')
 assert.equal((await draft()).data.values.boneOrbit,73)
 await click('#reset')
 assert.deepEqual((await draft()).data,clone.data)
 await click('#undo');assert.equal((await draft()).data.values.boneOrbit,73)
 const other=await save(label+'-copy')
 assert.notEqual(records[0],records[1])
 assert.deepEqual(await read(records[0]),original)
 assert.deepEqual(validate(other),{...sample,name:label+'-copy',values:{...sample.values,boneOrbit:73}})
 await p.reload();await ready()
 assert.equal((await draft()).basis.values.boneOrbit,-100)
 await click('#library');await choose('dad');await click('#fork');await closed()
 assert.equal(await p.inputValue('#previewRole'),'dad')
 const doc=await draft()
 assert.deepEqual({...doc.data,story:doc.story},study('dad'))
 assert.equal(doc.id,'')
 await snap('editor')
 await click('[data-bone="-100"]')
 assert.deepEqual((await draft()).data.values,{...doc.data.values,...allRegions(-100)})
 await p.dblclick('#s-boneOrbit')
 assert.equal((await draft()).data.values.boneOrbit,100)
 assert.equal((await draft()).data.values.boneLips,-100)
 await click('#clear')
 assert.deepEqual((await draft()).data,doc.data)
 await click('[data-bone="0"]')
 await click('#undo');assert.deepEqual((await draft()).data,doc.data)
 assert.deepEqual(errors,[])
 console.log('PASS 3 live studies, cards, full, side, mobile, cancel, training, rich-text clone, local save, undo, baseline, v7 and region blends')
}finally{
 await browser.close()
 for(const id of records)if(/^[a-f0-9-]{36}$/.test(id)){
   const file=new URL('./characters/'+id+'.json',import.meta.url)
   if([label,label+'-copy'].includes(JSON.parse(await readFile(file)).name))await unlink(file)
 }
}
