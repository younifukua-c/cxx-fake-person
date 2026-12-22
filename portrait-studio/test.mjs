import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {readFile,unlink} from 'node:fs/promises'
import {initial,ids,validate} from './schema.js'
const storage='E:/temp/Pineveil/Studio/'
const path='http://127.0.0.1:2051/'
assert.throws(()=>validate({...initial(),values:{}}))
assert.throws(()=>validate({...initial(),parts:{...initial().parts,hair:'../bad'}}))
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900}})
p.setDefaultTimeout(14000)
const faults=[],testKeys=new Set(),testName='test-'+Date.now()
function listen(tab){
 tab.on('pageerror',e=>faults.push(e.message))
 tab.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,420))})
 tab.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
}
listen(p)
const wait=n=>p.waitForTimeout(n)
const snap=async name=>{await wait(400);await p.screenshot({path:storage+name+'.jpg',quality:94})}
const ready=()=>p.waitForSelector('body[data-ready=true]')
const click=q=>p.click(q)
const move=async(k,v)=>{await p.fill('#n-'+k,''+v);await p.press('#n-'+k,'Enter')}
const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
const select=id=>click('[data-id="'+id+'"]')
async function save(copy=false){
 await click('#save')
 await p.fill('#rename',testName)
 await click(copy?'#duplicate':'#confirm')
 await p.waitForSelector('#savePanel',{state:'hidden'})
 const record=await draft()
 assert.ok(record.id);testKeys.add(record.id)
 const saved=await (await p.request.get(path+'characters/'+record.id)).json()
 assert.deepEqual(validate(saved),record.data)
 return record
}
try{
 await p.goto(path);await ready()
 await click('#freeze')
 await select('Hair_M_BobMessy')
 await move('volume',32);await move('curl',45);await move('grey',21)
 await click('#undo');assert.equal((await draft()).data.values.grey,0)
 await click('#redo');assert.equal((await draft()).data.values.grey,21)
 await select('0');await move('width',-23);await move('jaw',36)
 await select('2');await move('nose',-39)
 await select('1');await move('spacing',30);await select('olive')
 await select('4');await select('field');await move('normal',32)
 await click('#lightBtn');await click('[data-choice=rain]');await click('#reference')
 await snap('ref')
 await click('#reference')
 await select('5');await move('shoulders',46);await move('slope',36);await move('legs',35)
 await snap('form')
 const a=await save()
 await move('neckY',23);const other=await save(true);assert.notEqual(a.id,other.id)
 await p.reload();await ready()
 assert.deepEqual(await draft(),other)
 await click('#library');await p.locator('#saved button').filter({hasText:testName}).last().click()
 await p.waitForSelector('#files',{state:'hidden'})
 assert.deepEqual((await draft()).data,a.data)
 const download=p.waitForEvent('download')
 await click('#export')
 const file=await download,bytes=await readFile(await file.path())
 assert.deepEqual(JSON.parse(bytes),a.data)
 await click('#reset');await click('#library')
 await p.waitForSelector('#files[open]')
 await p.setInputFiles('#file',{name:'studio.json',mimeType:'application/json',buffer:bytes})
 await p.waitForSelector('#files',{state:'hidden'});assert.deepEqual((await draft()).data,a.data)
 await click('#library');await p.locator('#saved button').filter({hasText:testName}).last().click()
 await p.waitForSelector('#files',{state:'hidden'})
 const popup=p.waitForEvent('popup')
 await click('#preview');const game=await popup;listen(game)
 await game.waitForSelector('body[data-orbit=true] #stage[data-sculpt]',{timeout:30000})
 assert.equal(await game.getAttribute('body','data-portrait'),a.id)
 await game.waitForTimeout(450)
 await game.screenshot({path:storage+'game.jpg',quality:94})
 await game.keyboard.press('Escape');await game.waitForSelector('body[data-view=room]')
 assert.deepEqual(faults,[])
 console.log('PASS',ids.length,'parameters, two local characters, reload, undo/redo, import/export and in-game observation')
}catch(e){console.log(faults);await snap('failure');throw e}
finally{
 await browser.close()
 for(const k of testKeys){
   if(!/^[a-f0-9-]{36}$/.test(k))continue
   const f=new URL('./characters/'+k+'.json',import.meta.url)
   if(JSON.parse(await readFile(f)).name===testName)await unlink(f)
 }
}
