import assert from 'node:assert/strict'
import {readFile,unlink} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright-core'
import {initial,validate} from './schema.js'
import {study,castKeys} from './portraits.js'
import {studyValues,studies,varyFace} from './face-studies.js'

const legacy=initial()
delete legacy.values.palmSeed
const upgraded=validate(legacy)
assert.deepEqual(upgraded,initial())
assert.notEqual(validate(legacy,'a').values.palmSeed,validate(legacy,'b').values.palmSeed)
assert.equal(validate(legacy,'a').values.palmSeed,validate({...legacy,name:'renamed'},'a').values.palmSeed)
assert.equal(validate({...upgraded,name:'renamed'}).values.palmSeed,upgraded.values.palmSeed)
for(const palmSeed of [-1,.5,2**32,null,'32'])assert.throws(()=>validate({...legacy,values:{...legacy.values,palmSeed}}))
const ids=new Set(castKeys.map(key=>study(key).values.palmSeed))
assert.equal(ids.size,castKeys.length)
const prints=new Set(),faces=new Set()
for(let i=0;i<512;i++){
 const input=initial('sample/'+i),v=input.values
 Object.assign(v,studyValues([0,1,2],i%studies.length))
 const modified=varyFace([0,1,2],v,i)
 assert.deepEqual(modified,varyFace([2,0,1],v,i))
 const eyes=varyFace([1],v,i)
 for(const key of Object.keys(eyes))assert.equal(eyes[key],modified[key])
 for(const key of ['years','palmSeed','tone','adiposity','jaw','nose'])assert.ok(!(key in eyes))
 for(const key of Object.keys(modified))assert.ok(Object.hasOwn(v,key),key)
 Object.assign(v,modified)
 assert.deepEqual(validate(JSON.parse(JSON.stringify(input))),input)
 assert.equal(v.palmSeed,initial('sample/'+i).values.palmSeed)
 prints.add(v.palmSeed);faces.add(JSON.stringify(modified))
}
assert.equal(prints.size,512)
assert.ok(faces.size>495)
console.log('PASS 512 repeatable shape and print combinations, migration, region isolation')
if(process.argv.includes('--data'))process.exit(0)

const dir='E:/temp/Pineveil/Studio/',origin='http://127.0.0.1:2052/'
assert.match(process.env.TEMP,/^E:/i)
const browser=await chromium.launch({channel:'chrome',headless:true})
const label='hand-'+randomUUID()
let record
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-360))})
 const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
 const settle=async()=>{
   await p.waitForSelector('body[data-ready=true]')
   await p.click('#freeze')
   await p.waitForTimeout(430)
 }
 const snap=async name=>{
   await p.waitForTimeout(450)
   await p.screenshot({path:dir+name+'.jpg',quality:96})
 }
 const checksum=()=>p.evaluate(async()=>{
   for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=320
   const ctx=canvas.getContext('2d'),src=document.getElementById('portrait')
   ctx.drawImage(src,src.width/2-160,src.height/2-160,320,320,0,0,320,320)
   let h=5381
   for(const n of new Uint32Array(ctx.getImageData(0,0,320,320).data.buffer))h=(h*33)^n
   return h
 })
 await p.goto(origin+'?view=finger')
 await settle()
 // Reframe after freezing, so the comparison uses the same breathing phase.
 await p.getByText('指腹特写',{exact:true}).click()
 await p.waitForTimeout(430)
 const before=await checksum(),source=(await draft()).data
 await p.getByText('随机掌纹',{exact:true}).click()
 const after=await checksum(),rolled=(await draft()).data
 assert.notEqual(before,after)
 assert.notEqual(rolled.values.palmSeed,source.values.palmSeed)
 assert.deepEqual(rolled,{...source,values:{...source.values,palmSeed:rolled.values.palmSeed}})
 await p.click('#undo');assert.equal(await checksum(),before)
 await p.click('#redo');assert.equal(await checksum(),after)
 await snap('palm-studio-finger')
 await p.getByText('掌纹特写',{exact:true}).click()
 await snap('palm-studio-center')
 const palm=await checksum()
 await p.click('#undo');assert.notEqual(await checksum(),palm)
 await p.click('#redo');assert.equal(await checksum(),palm)
 await p.click('#tabs [data-id="0"]')
 await p.locator('.mix-fields input').first().uncheck()
 await p.locator('.mix-fields input').last().uncheck()
 await p.click('[data-vary=face]')
 const varied=(await draft()).data
 assert.notDeepEqual(varied.values,rolled.values)
 for(const k of ['palmSeed','years','nose','jaw'])assert.equal(varied.values[k],rolled.values[k])
 assert.equal((await draft()).id,'')
 await p.click('#save');await p.fill('#rename',label);await p.click('#confirm')
 await p.waitForSelector('#savePanel',{state:'hidden'})
 const saved=await draft()
 record=saved.id
 assert.match(record,/^[a-f0-9-]{36}$/)
 const file=await (await p.request.get(origin+'characters/'+record)).json()
 assert.deepEqual(validate(file),{...varied,name:label})
 await p.reload();await settle()
 assert.deepEqual((await draft()).data,saved.data)
 const sampled=await p.evaluate(async id=>(await (await import('/studio/preview.js')).previewStudy(id)).values.palmSeed,record)
 assert.equal(sampled,rolled.values.palmSeed)
 const newRole=async()=>{
   await p.click('#library')
   await p.click('#new')
   return (await draft()).data.values.palmSeed
 }
 const first=await newRole(),second=await newRole()
 assert.notEqual(first,second)
 await p.click('#reset')
 assert.equal((await draft()).data.values.palmSeed,second)
 assert.deepEqual(errors,[])
 console.log('PASS finger and palm WebGL changes, undo/redo pixels, save, reload, game sampler')
}finally{
 await browser.close()
 if(/^[a-f0-9-]{36}$/.test(record)){
   const file=new URL('./characters/'+record+'.json',import.meta.url)
   if(JSON.parse(await readFile(file,'utf8')).name===label)await unlink(file)
 }
}
