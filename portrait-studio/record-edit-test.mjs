import assert from 'node:assert/strict'
import {readFile,unlink} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {referenceStudy} from './profile-studies.js'
import {validate} from './schema.js'

const origin='http://127.0.0.1:2051/',out=process.env.INSPECTION_OUTPUT
for(const dir of [out,process.env.TMP,process.env.TEMP,process.env.TMPDIR])assert.match(dir,/^E:[/\\]/i)
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900}})
const mine=new Set(),errors=[],prefix='资料测试-'+Date.now()
const click=s=>p.click(s),ready=()=>p.waitForSelector('body[data-ready=true]')
const close=sel=>p.waitForSelector(sel,{state:'hidden'})
const draft=()=>p.evaluate(()=>JSON.parse(localStorage['pineveil.studio.draft.1']))
const read=async id=>validate(await (await p.request.get(origin+'characters/'+id)).json(),id)
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:93})
const story='#story .ql-editor'
p.setDefaultTimeout(22000)
p.on('pageerror',e=>errors.push(e.message))
// Never expose personal records to the test or redirect edits to them.
await p.route('**/characters*',async route=>{
 const req=route.request()
 if(req.url()===origin+'characters'){
   if(req.method()==='GET'){
     const json=await Promise.all([...mine].map(async id=>{
       const {name,at}=await (await p.request.get(origin+'characters/'+id)).json()
       return {id,name,at}
     }))
     return route.fulfill({json})
   }
   const result=await route.fetch()
   assert.ok(result.ok())
   mine.add((await result.json()).id)
   return route.fulfill({response:result})
 }
 assert.ok(mine.has(req.url().split('/').at(-1)))
 return route.continue()
})
const submit=async()=>{await click('#confirm');await close('#savePanel')}
const pick=async key=>{await click('[data-record="'+key+'"]');await p.waitForSelector('#editDetails:enabled')}
try{
 await p.goto(origin+'?view=library&study=yun')
 await ready()
 await p.waitForSelector('#editDetails:enabled')
 const initial=await draft()
 assert.equal(await p.textContent('#sitterName'),'许云舟')
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('#files .studies img')).every(i=>i.naturalWidth>0))
 await shot('library')
 await click('#editDetails')
 await p.fill('#rename','林知远')
 await click(story);await p.keyboard.insertText('山里的第一个冬天。')
 await p.keyboard.press('Control+a');await click('.ql-bold')
 await p.keyboard.press('End')
 await p.waitForFunction(()=>document.querySelector('#storyCount').textContent!=='0 字')
 await shot('story')
 await p.keyboard.press('Escape');await click('#discardChanges')
 assert.equal(mine.size,0)
 assert.equal(await p.textContent('#sitterName'),'许云舟')
 await click('#editDetails')
 await p.fill('#rename',prefix)
 await click(story);await p.keyboard.insertText('山里的第一个冬天。')
 await p.keyboard.press('Control+a');await click('.ql-bold')
 await submit()
 const [id]=mine
 assert.equal(await p.textContent('#sitterName'),prefix)
 assert.match(await p.textContent('#sitterStory'),/山里/)
 const first=await read(id)
 const {story:savedStory,...shape}=first
 assert.deepEqual(shape,{...referenceStudy('yun'),name:prefix})
 assert.equal(savedStory.ops[0].attributes.bold,true)
 assert.deepEqual(await draft(),initial)
 await p.setViewportSize({width:390,height:844})
 await shot('mobile')
 assert.ok(await p.evaluate(()=>document.querySelector('.choose-record').scrollWidth<=document.querySelector('.choose-record').clientWidth))
 await p.setViewportSize({width:1440,height:900})
 await click('#editDetails')
 assert.equal(await p.textContent(story+' strong'),'山里的第一个冬天。')
 await p.fill('#rename',prefix+'甲')
 await submit()
 assert.equal(mine.size,1)
 assert.deepEqual(await read(id),{...first,name:prefix+'甲'})
 await click('#editRecord');await close('#files')
 await p.waitForSelector('#fit:enabled')
 assert.equal((await draft()).id,id)
 await p.fill('#n-cheekApron','17.4');await p.press('#n-cheekApron','Enter')
 const changed=(await draft()).data
 await click('#editInfo');await p.fill('#rename',prefix+'乙')
 await click(story);await p.keyboard.press('Control+End');await p.keyboard.insertText('雪还没停。')
 await submit()
 const renamed=await read(id)
 assert.equal(renamed.name,prefix+'乙')
 assert.deepEqual(renamed.values,first.values)
 assert.deepEqual((await draft()).data,{...changed,name:renamed.name})
 assert.equal(await p.textContent('#state'),'本地草稿')
 await click('#library');await p.waitForSelector('#editRecord:enabled:visible')
 assert.equal(await p.getAttribute('#saved [aria-pressed=true]','data-record'),id)
 await click('#editRecord');await close('#files')
 assert.equal((await draft()).data.values.cheekApron,17.4)
 await click('#library');await pick('leon')
 await click('#editDetails');await p.fill('#rename',prefix+'丙');await submit()
 assert.equal(mine.size,2)
 assert.equal((await draft()).id,id)
 const second=[...mine][1]
 await click('#editRecord');await click('#switchDraft .dismiss')
 await click('#files .dismiss');await close('#files')
 assert.equal((await draft()).data.values.cheekApron,17.4)
 await click('#library');await pick(second)
 await click('#editRecord');await click('#keepDraft');await submit()
 await close('#files')
 assert.equal((await draft()).id,second)
 assert.deepEqual(await read(id),{...renamed,values:changed.values})
 assert.deepEqual(await read(second),{...referenceStudy('leon'),name:prefix+'丙'})
 await p.reload();await ready();await click('#library');await pick(id)
 await click('#editDetails');assert.match(await p.textContent(story),/雪还没停/)
 await click(story);await p.keyboard.press('Control+a');await p.keyboard.press('Backspace')
 await submit()
 assert.equal((await read(id)).story,undefined)
 assert.equal(await p.textContent('#sitterStory'),'')
 await click('#editRecord');await close('#files')
 const download=p.waitForEvent('download')
 await click('#export')
 const exported=JSON.parse(await readFile(await (await download).path()))
 assert.deepEqual(exported,await read(id))
 assert.deepEqual(errors,[])
 assert.equal(mine.size,2)
 console.log('PASS preset, rich text, cancel, rename by ID, pending shape, switch guard, save, reload, clear, export, mobile')
}finally{
 await browser.close()
 for(const id of mine){
   assert.match(id,/^[a-f0-9-]{36}$/)
   const file=new URL('./characters/'+id+'.json',import.meta.url)
   if(JSON.parse(await readFile(file)).name.startsWith(prefix))await unlink(file)
 }
}
