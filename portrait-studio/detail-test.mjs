import {strict as assert} from 'node:assert'
import {readFile,unlink} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {validate,initial} from './schema.js'
import {optionalShape} from './face-fields.js'
import {dimensions} from './map-library.mjs'
import {studies} from './face-studies.js'

const dir='E:/temp/Pineveil/Studio/'
assert.ok(process.env.TEMP.startsWith('E:'))
const legacy=initial()
for(const id of optionalShape)delete legacy.values[id]
assert.deepEqual(validate(legacy),initial())
assert.throws(()=>validate({...initial(),details:{pattern:0,strokes:[{kind:'grow',points:[[1,2,NaN]]}]}}))
assert.throws(()=>validate({...initial(),maps:{normal:'../outside'}}))
const png=new URL('../Unreal/Saved/SkinStudies/ranger/MH_GuWeidong/Maps/Head_Normal.png',import.meta.url)
assert.equal(dimensions(await readFile(png)),2048)
const browser=await chromium.launch({channel:'chrome',headless:true})
let record
const label='brush-test-'+Date.now()
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-300))})
 const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
 const origin='http://127.0.0.1:2052/'
 const snap=async name=>{
   await p.mouse.move(0,0);await p.waitForTimeout(460)
   await p.screenshot({path:dir+'detail-'+name+'.jpg',quality:93})
 }
 const ready=async()=>{await p.waitForSelector('body[data-ready=true]');await p.click('#freeze');await p.waitForTimeout(410)}
 const tab=async n=>{await p.click('#tabs [data-id="'+n+'"]');await p.waitForTimeout(400)}
 const adjust=async (id,n)=>{await p.fill('#n-'+id,String(n));await p.press('#n-'+id,'Enter')}
 const frame=()=>p.evaluate(async()=>{
   for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)
   const cvs=document.querySelector('#portrait'),off=document.createElement('canvas')
   off.width=cvs.width;off.height=cvs.height
   const ctx=off.getContext('2d');ctx.drawImage(cvs,0,0)
   let hash=5381
   for(const v of new Uint32Array(ctx.getImageData(0,0,cvs.width,cvs.height).data.buffer))hash=(hash*33)^v
   return hash
 })
 await p.goto(origin+'?view=shape');await ready()
 if(await p.getAttribute('#fit','aria-pressed')==='true')await p.click('#fit')
 const samples=new Set()
 for(const i of studies.keys()){
   await p.click('[data-study="'+i+'"]')
   samples.add(await frame())
   await snap('study'+i)
 }
 assert.equal(samples.size,studies.length)
 const previous=(await draft()).data
 await p.locator('.mix-fields input').first().uncheck()
 await p.locator('.mix-fields input').last().uncheck()
 await p.click('[data-study="1"]')
 const after=(await draft()).data
 for(const id of ['width','boneCheek','nose','noseBase','years','tone'])assert.equal(after.values[id],previous.values[id])
 assert.notEqual(after.values.eyeOpen,previous.values.eyeOpen)
 assert.deepEqual(after.parts,previous.parts)
 console.log('PASS',studies.length,'studies and regional blending')
 await p.click('#reset');await tab(5)
 await snap('base')
 const builds=new Set()
 for(const button of await p.locator('[data-build]').all()){
   await button.click();builds.add(await frame())
 }
 assert.equal(builds.size,6)
 await snap('heavy')
 await p.click('[data-build="匀称"]')
 await adjust('adiposity',100)
 await snap('large')
 await p.click('[data-choice=side]');await snap('large-side')
 await p.click('#fit');await p.waitForSelector('#fit[aria-pressed=true]');await snap('fit')
 await p.click('[data-choice=front]');await snap('fit-front')
 await p.click('#fit');await p.waitForSelector('#fit[aria-pressed=false]')
 await p.click('#reset');await tab(4)
 await p.click('[data-dab=mole]');await p.waitForTimeout(430)
 const point=async (x,y)=>p.mouse.click(x,y)
 const clean=await frame()
 await point(670,440)
 assert.notEqual(await frame(),clean)
 await p.click('#undo');assert.equal(await frame(),clean)
 await p.click('#redo')
 await p.click('#dab-mirror')
 for(const [id,x,y] of [['dust',685,457],['bump',619,415],['pit',654,471],['wipe',667,430]]){
   await p.click('[data-dab='+id+']')
   const before=await frame()
   await point(x,y)
   assert.notEqual(await frame(),before,id)
 }
 await p.click('#scatter');await snap('ink')
 await p.click('.map-library summary')
 for(const key of ['color','normal','srmf']){
   const res=p.waitForResponse(r=>r.url().endsWith('/skin-source/'+key))
   await p.click('[data-channel='+key+'][data-source=dcc]')
   assert.ok((await res).ok())
   await p.waitForFunction(k=>document.querySelector('[data-size-for='+k+']').textContent==='2K',key)
 }
 await snap('dcc')
 await p.setInputFiles('input[data-map=normal]',(await import('node:url')).fileURLToPath(png))
 await p.waitForFunction(()=>document.querySelector('[data-channel=normal][data-source=local]').classList.contains('on'))
 await p.waitForFunction(()=>document.querySelector('[data-size-for=normal]').textContent==='2K')
 console.log('PASS pigment strokes, undo, 3 DCC channels and PNG import')
 await tab(3);await p.getByRole('button',{name:'胡须',exact:true}).click()
 await p.click('[data-dab=grow]');await p.waitForTimeout(480)
 const bare=await frame()
 await p.mouse.move(674,490);await p.mouse.down();await p.mouse.move(700,392,{steps:8});await p.mouse.up()
 const grown=await frame()
 if(grown===bare){
   await snap('brush-check')
   console.log('笔触',JSON.stringify((await draft()).data.details?.strokes.at(-1))?.slice(0,280),await p.textContent('#toast'),errors)
 }
 assert.notEqual(grown,bare)
 await p.click('[data-dab=shave]');await point(688,446)
 assert.notEqual(await frame(),grown)
 await p.click('[data-dab=restore]');await point(690,436)
 await snap('grow')
 await p.click('#save');await p.fill('#rename',label);await p.click('#confirm')
 await p.waitForSelector('#savePanel',{state:'hidden'})
 const saved=await draft()
 record=saved.id
 assert.equal(saved.data.details.strokes.length,8)
 const fromDisk=validate(await (await p.request.get(origin+'characters/'+record)).json())
 assert.deepEqual(fromDisk,saved.data)
 const popup=p.waitForEvent('popup')
 await p.click('#preview')
 const game=await popup,gameErrors=[]
 game.on('pageerror',error=>gameErrors.push(error.message))
 await game.waitForSelector('body[data-orbit=true][data-portrait="'+record+'"] #stage[data-sculpt]',{timeout:60000})
 assert.ok(await game.evaluate(hash=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/skin-source/'+hash)),fromDisk.maps.normal))
 await game.mouse.move(620,390);await game.mouse.down()
 await game.mouse.move(786,376,{steps:9});await game.mouse.up()
 await game.waitForTimeout(500)
 await game.screenshot({path:dir+'detail-game-turn.jpg',quality:94})
 assert.deepEqual(gameErrors,[])
 await game.close()
 await p.reload();await ready();assert.deepEqual((await draft()).data,fromDisk)
 assert.deepEqual(errors,[])
 console.log('PASS region growth, shave, reset, save and reload')
}finally{
 await browser.close()
 if(/^[a-f0-9-]{36}$/.test(record)){
   const f=new URL('./characters/'+record+'.json',import.meta.url)
   if(JSON.parse(await readFile(f)).name===label)await unlink(f)
 }
}
