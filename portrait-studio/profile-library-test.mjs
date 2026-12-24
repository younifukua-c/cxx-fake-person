import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFile,unlink} from 'node:fs/promises'
import {profileKeys,referenceStudy} from './profile-studies.js'
import {validate} from './schema.js'
import {lowerLashLooks,lookValues} from './features.js'

const origin='http://127.0.0.1:2051/',out='E:/temp/Pineveil/Studio/face-pair/'
for(const name of ['TEMP','TMP','TMPDIR'])assert.match(process.env[name],/^E:[/\\]/i)
const browser=await chromium.launch({channel:'chrome',headless:true})
const saved=new Map(),errors=[]
try{
 for(const key of profileKeys){
   const preset=referenceStudy(key)
   const p=await browser.newPage({viewport:{width:1440,height:900}})
   const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
   p.on('pageerror',e=>errors.push(e.message))
   p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
   // Neither read nor display the user's library.
   await p.route(origin+'characters',r=>r.request().method()==='GET'?r.fulfill({json:[]}):r.continue())
   await p.goto(origin+'?view=library&study='+key)
   await p.waitForSelector('#fork:enabled')
   assert.equal(await p.textContent('#sitterName'),preset.name)
   assert.notEqual((await draft()).data.name,preset.name)
   await p.waitForFunction(()=>Array.from(document.querySelectorAll('.studies img')).every(img=>img.naturalWidth>0))
   await p.screenshot({path:out+key+'-library.jpg',quality:94})
   await p.click('#fork')
   await p.waitForSelector('#stage > #portrait')
   assert.deepEqual((await draft()).data,preset)
   assert.equal((await draft()).id,'')
   const expected=structuredClone(preset)
   async function enter(field,number){
     const input=p.locator('#n-'+field)
     await input.fill(String(number))
     await input.press('Enter')
     expected.values[field]=number
     assert.deepEqual((await draft()).data,expected)
   }
   await enter('cheekApron',14.7)
   await p.click('#undo')
   assert.deepEqual((await draft()).data,preset)
   await p.click('#redo')
   assert.deepEqual((await draft()).data,expected)
   await p.click('#tabs [data-id="1"]')
   await enter('lidLiftLeft',-7.3)
   await enter('lidLiftRight',11.8)
   const slider=p.locator('#s-eyeOpen')
   await slider.press('ArrowRight')
   expected.values.eyeOpen+=.1
   assert.deepEqual((await draft()).data,expected)
   await p.getByRole('button',{name:'调睫毛',exact:true}).click()
   await p.click('[data-lower-lashes="短疏"]')
   Object.assign(expected.values,lookValues(lowerLashLooks,lowerLashLooks['短疏']))
   assert.deepEqual((await draft()).data,expected)
   await p.getByRole('button',{name:'微调 8 项'}).click()
   await enter('lashGauge',-13.6)
   await enter('lowerDensity',-35.7)
   await p.click('#save')
   expected.name='pair-check-'+key+'-'+Date.now()
   await p.fill('#rename',expected.name)
   await p.click('#confirm')
   await p.waitForSelector('#savePanel',{state:'hidden'})
   const {id}=await draft()
   assert.match(id,/^[a-f0-9-]{36}$/)
   saved.set(id,expected.name)
   assert.deepEqual(validate(await (await p.request.get(origin+'characters/'+id)).json()),expected)
   await p.goto(origin+'?view=lashes')
   await p.waitForSelector('body[data-ready=true]')
   assert.deepEqual((await draft()).data,expected)
   await p.waitForSelector('#lashShelf')
   assert.ok(await p.locator('#lashShelf').evaluate(e=>e.getBoundingClientRect().top<innerHeight-120))
   await p.click('#freeze')
   await p.screenshot({path:out+key+'-lashes.jpg',quality:94})
   const opened=p.waitForEvent('popup')
   await p.click('#preview')
   const game=await opened
   game.on('pageerror',e=>errors.push(e.message))
   await game.waitForSelector('body[data-orbit=true][data-portrait="'+id+'"] #stage[data-sculpt]')
   await game.screenshot({path:out+key+'-play.jpg',quality:94})
   await game.close()
   await p.close()
   console.log('PASS',key,'preview, fork, left/right, decimal steps, undo, save, reload, game preview')
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 for(const [id,name] of saved){
   const file=new URL('./characters/'+id+'.json',import.meta.url)
   if(JSON.parse(await readFile(file)).name===name)await unlink(file)
 }
}
