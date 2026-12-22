import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {readFile,unlink} from 'node:fs/promises'
import {initial,ids,validate} from './schema.js'
import {originals} from './clothes.js'
const storage='E:/temp/Pineveil/Studio/'
const path='http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051)+'/'
assert.throws(()=>validate({...initial(),values:{}}))
assert.throws(()=>validate({...initial(),parts:{...initial().parts,hair:'../bad'}}))
assert.throws(()=>validate({...initial(),values:{...initial().values,years:103}}))
assert.throws(()=>validate({...initial(),parts:{...initial().parts,jacket:'missing'}}))
const v3={...initial(),format:'pineveil.gu.studio/3'}
for(const k of Object.keys(originals))delete v3.parts[k]
assert.deepEqual(validate(v3),initial())
const legacy={...initial(),format:'pineveil.gu.studio/1'}
delete legacy.parts.gender
delete legacy.values.years
delete legacy.values.browGap
legacy.values.spacing=-42
assert.deepEqual(validate(legacy),{...initial(),values:{...initial().values,spacing:-42}})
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
 await click('[aria-label="展开全部发型"]')
 assert.equal(await p.locator('.tiles img').count(),40)
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('.tiles img')).every(i=>i.naturalWidth>0))
 await click('[aria-label="切换缩略图角度"]')
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('.tiles img')).every(i=>i.src.endsWith('-back.webp')&&i.naturalWidth>0))
 await click('[aria-label="束辫"]');await select('Hair_S_LowPonytail')
 await click('[aria-label="卷发"]')
 await select('Hair_M_BobMessy')
 await move('volume',32);await move('curl',45);await move('grey',21)
 await click('#undo');assert.equal((await draft()).data.values.grey,0)
 await click('#redo');assert.equal((await draft()).data.values.grey,21)
 await select('female');await move('years',57);await move('wear',18)
 await p.fill('#paramSearch','眉距');await p.press('#paramSearch','Enter')
 await move('browGap',62)
 await select('6');await move('earTip',43)
 await select('7');await move('thumb',54);await move('nails',22)
 await select('3');await click('[aria-label="束辫"]');await select('Hair_S_LowPonytail')
 await select('0');await move('width',-23);await move('jaw',36)
 await select('2');await move('nose',-39);await move('smileArc',28)
 await select('1');await move('spacing',30);await select('olive')
 await select('4');await select('field');await move('normal',32);await move('fold',55)
 await click('#lightBtn');await click('[data-choice=rain]');await click('#reference')
 await snap('ref')
 await click('#reference')
 await select('5');await move('shoulders',46);await move('slope',36);await move('legs',35);await move('bust',30)
 await snap('form')
 await select('8');await click('[data-wear=forest]')
 await click('[data-slot=lining]');await click('[data-wear=flannel]')
 await click('[data-slot=boots]');await click('[data-wear=black]')
 await click('[data-slot=set]')
 assert.equal((await draft()).data.parts.lining,'flannel')
 assert.equal((await draft()).data.parts.jacket,'forest')
 const a=await save()
 await select('5')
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
 const action=id=>game.locator('[data-do="'+id+'"]:visible').first().click({timeout:6000})
 await game.setViewportSize({width:1440,height:810})
 await game.waitForTimeout(350)
 await game.mouse.click(836,483)
 await action('kit')
 const kit=game.locator('.inspect-print.kit[data-jacket="forest"]')
 await kit.waitFor({timeout:8500})
 assert.match(await game.locator('#choices .head').innerText(),/守夜棉服/)
 const rect=await kit.boundingBox()
 await game.mouse.click(rect.x+rect.width*.33,rect.y+rect.height*.73)
 assert.match(await game.locator('#choices').innerText(),/空的/)
 await game.waitForTimeout(350)
 await game.screenshot({path:storage+'game-lining.jpg',quality:94})
 await game.mouse.click(rect.x+rect.width*.65,rect.y+rect.height*.71)
 await action('ask-screen')
 await action('dress')
 await game.waitForSelector('#action [data-do="dress"]',{state:'hidden',timeout:8500})
 await game.waitForTimeout(2200)
 await game.screenshot({path:storage+'game-dressed.jpg',quality:94})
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
