import assert from 'node:assert/strict'
import {readFile,unlink} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {study} from './portraits.js'
import {resolveCut} from './beards.js'
import {snapshot} from './restore.js'

const origin='http://127.0.0.1:2051/',out=process.env.INSPECTION_OUTPUT
for(const dir of [out,process.env.TMP,process.env.TEMP,process.env.TMPDIR])assert.match(dir,/^E:[/\\]/i)
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1366,height:820}})
const mine=new Set(),errors=[],prefix='底稿测试-'+Date.now()
const click=s=>p.click(s),ready=()=>p.waitForSelector('body[data-ready=true]')
const closed=sel=>p.waitForSelector(sel,{state:'hidden'})
const draft=()=>p.evaluate(()=>JSON.parse(localStorage['pineveil.studio.draft.1']))
const read=async id=>(await p.request.get(origin+'characters/'+id)).json()
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:94})
const tab=i=>click('#tabs [data-id="'+i+'"]')
const beard=async()=>{await tab(3);await p.getByRole('button',{name:'胡须',exact:true}).click()}
const roots=async visible=>p.waitForFunction(on=>{
 const face=document.querySelector('#portrait').studioActor.face
 const mesh=face.getObjectByName('studio-beard')
 return mesh?.visible===on&&(mesh.geometry.userData.roots.length>0)===on&&
   (on||!face.geometry.attributes.beardMask.array.some(v=>v!==0))
},visible)
p.setDefaultTimeout(32000)
p.on('pageerror',e=>errors.push(e.message))
// In this isolated tab only, check the actual strand mesh in addition to the draft.
await p.route('**/studio/view.js*',async route=>{
 const response=await route.fetch()
 const body=(await response.text()).replace('const actor=await portrait(','const actor=canvas.studioActor=await portrait(')
 await route.fulfill({response,body})
})
await p.route('**/characters*',async route=>{
 const req=route.request()
 if(req.url()===origin+'characters'){
   if(req.method()==='GET'){
     const json=await Promise.all([...mine].map(async id=>{
       const {name,at}=await read(id)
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
async function save(name){
 await click('#save');await p.fill('#rename',name);await click('#confirm');await closed('#savePanel')
 const {id}=await draft()
 assert.ok(mine.has(id))
 return id
}
async function open(id,button){
 await p.waitForSelector('#fit:enabled')
 await click('#library');await click('[data-record="'+id+'"]');await click(button+':enabled');await closed('#files')
}
const skin={kind:'mole',radius:1,power:85,mirror:false,points:[[34,43,70]]}
const grow={kind:'grow',radius:9,power:100,mirror:true,points:[[37,-18,59]]}
async function clean(){
 const {data}=await draft()
 assert.equal(data.parts.beard,'clean')
 assert.ok(Object.values(resolveCut(data.parts)).every(v=>v==='none'))
 assert.deepEqual(data.details,{pattern:42,strokes:[skin]})
 await roots(false)
}
try{
 const sample=study('gu')
 sample.name=prefix+'-原型'
 Object.assign(sample.parts,{beard:'lip',patch:'bridge',cheeks:'boxed',ear_left:'prism'})
 Object.assign(sample.values,{eyeOpen:33,beardLip:44,moustacheLeftDensity:45,moustacheRightDensity:-56})
 sample.details={pattern:42,strokes:[grow,skin,{...grow,kind:'shave',radius:2}]}
 await p.goto(origin+'?view=beard');await ready();await click('#library')
 await p.setInputFiles('#file',{name:'base.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))})
 await closed('#files')
 await beard()
 await p.selectOption('[data-zone=goatee]','anchor')
 const idA=await save(prefix+'-A'),original=await read(idA),a=snapshot(original)
 assert.equal(original.basis.parts.goatee,sample.parts.goatee)
 await open(idA,'#fork')
 const start=await draft()
 assert.deepEqual(start.basis,a)
 await beard();await roots(true);await p.waitForTimeout(650);await shot('beard-panel')
 assert.equal(await p.textContent('#basisName'),a.name)
 await click('.beard-cards [data-id=lip]');await clean()
 await click('#undo');await roots(true)
 assert.deepEqual((await draft()).data,start.data)
 await click('#redo');await clean()
 await click('#clear');await roots(true)
 assert.deepEqual((await draft()).data,start.data)
 await click('[data-clear]')
 assert.deepEqual((await draft()).data.details.strokes,[skin])
 await click('[data-revert]')
 assert.deepEqual((await draft()).data,start.data)
 await p.getByRole('button',{name:'左右联调',exact:true}).click()
 await p.fill('#n-moustacheLeftDensity','9');await p.press('#n-moustacheLeftDensity','Enter')
 assert.equal((await draft()).data.values.moustacheRightDensity,9)
 await p.getByRole('button',{name:'还原本区',exact:true}).click()
 assert.deepEqual((await draft()).data,start.data)
 await click('[data-dab=grow]')
 await click('#identity [data-id=female]');await clean()
 assert.equal(await p.getAttribute('[data-dab=""]','aria-pressed'),'true')
 await p.waitForTimeout(650);await shot('clean')
 await click('.beard-cards [data-id=lip]');await roots(true)
 await click('#removePart');await clean()
 await click('#clear');await roots(true)
 assert.equal((await draft()).data.parts.gender,'female')
 await click('.beard-cards [data-id=clean]');await clean()
 console.log('PASS active cut, mixed regions, brush, clean, female, undo/redo, live mesh')
 await tab(1)
 const eyes=(await draft()).data
 await click('[data-aperture="圆大眼"]')
 assert.notEqual((await draft()).data.values.eyeOpen,33)
 await p.getByRole('button',{name:'还原眼睛大小',exact:true}).click()
 assert.deepEqual((await draft()).data,eyes)
 await tab(3);await click('.tiles button.on')
 assert.equal((await draft()).data.parts.hair,'none')
 await click('#clear')
 assert.deepEqual((await draft()).data,eyes)
 await tab(9);await click('#removePart')
 assert.equal((await draft()).data.parts.ear_left,'none')
 await click('#clear')
 assert.deepEqual((await draft()).data,eyes)
 await tab(8);await click('[data-slot=jacket]');await click('[data-wear=nordic]')
 assert.equal((await draft()).data.parts.jacket,'nordic')
 await p.getByRole('button',{name:'还原外衣',exact:true}).click()
 assert.deepEqual((await draft()).data,eyes)
 console.log('PASS eye preset restores nonzero values, hair, jewelry, clothes, unrelated fields')
 const idB=await save(prefix+'-B'),b=await read(idB)
 assert.notEqual(idA,idB)
 assert.deepEqual(b.basis,a)
 await p.evaluate(()=>localStorage.clear())
 await p.reload();await ready()
 await open(idB,'#editRecord')
 await beard();await clean()
 await click('#clear');await roots(true)
 const restored=(await draft()).data
 assert.equal(restored.parts.gender,'female')
 assert.equal(restored.parts.goatee,'anchor')
 assert.deepEqual(restored.details,a.details)
 await click('#reset')
 assert.deepEqual((await draft()).data,{...a,name:b.name})
 assert.deepEqual(await read(idA),original)
 assert.deepEqual(await read(idB),b)
 assert.deepEqual(errors,[])
 console.log('PASS A to B, independent baseline, reload without cache, full reset, original untouched')
}finally{
 await browser.close()
 for(const id of mine){
   assert.match(id,/^[a-f0-9-]{36}$/)
   const file=new URL('./characters/'+id+'.json',import.meta.url)
   if(JSON.parse(await readFile(file)).name.startsWith(prefix))await unlink(file)
 }
}
