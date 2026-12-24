import {strict as assert} from 'node:assert'
import {readFile,unlink,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {initial,validate} from './schema.js'
import {zones,beardFields,followCut} from './beards.js'
import {eyeLooks,lipLooks,eyeFields,lipFields,patrolFeatures,eyeSizes,eyelids,lashLooks,lowerLashLooks,lookValues} from './features.js'
import {lashFields} from './face-fields.js'

const legacy={...initial(),format:'pineveil.gu.studio/6',story:{ops:[{insert:'林场手记\n'}]}}
for(const key of Object.keys(followCut))delete legacy.parts[key]
for(const [id] of [...eyeFields,...lipFields,...beardFields])delete legacy.values[id]
assert.deepEqual(validate(legacy),{...initial(),story:legacy.story})
const old=initial()
for(const [key] of lashFields)delete old.values[key]
assert.deepEqual(validate(old),initial())
assert.throws(()=>validate({...old,values:{...old.values,lashLength:101}}))
const dir='E:/temp/Pineveil/Studio/',url='http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051)+'/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[],samples=[],testName='face-check-'+Date.now()
let saved
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,340))})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
const click=q=>p.click(q)
const ready=async()=>{await p.waitForSelector('body[data-ready=true]');await click('#freeze');await p.waitForTimeout(450)}
const snap=async label=>{
 await p.waitForTimeout(480)
 await p.mouse.move(10,10)
 await p.screenshot({path:dir+'features-'+label+'.jpg',quality:95})
}
const checksum=()=>p.evaluate(async()=>{
 for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
 const off=document.createElement('canvas'),canvas=document.querySelector('#portrait')
 off.width=canvas.width;off.height=canvas.height
 const ctx=off.getContext('2d');ctx.drawImage(canvas,0,0)
 const pixels=new Uint32Array(ctx.getImageData(0,0,off.width,off.height).data.buffer)
 let h=2166136261
 for(const v of pixels)h=Math.imul(h^v,16777619)
 return h>>>0
})
try{
 await p.goto(url+'?view=beard');await ready()
 assert.equal(await p.locator('.beard-cards img').count(),24)
 assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.beard-cards img')].every(el=>el.naturalWidth>0)))
 await click('.patrol-study')
 await snap('reference')
 const ref=(await draft()).data
 assert.equal(ref.parts.beard,'patrol')
 for(const [key,n] of Object.entries(patrolFeatures))assert.equal(ref.values[key],n)
 samples.push({group:'study',id:'patrol',hash:await checksum()})
 await click('#undo');assert.deepEqual((await draft()).data,initial())
 await click('#redo');assert.deepEqual((await draft()).data,ref)
 await click('#clear')
 await click('.beard-cards [data-id=clean]')
 await p.getByRole('button',{name:'分区混搭',exact:true}).click()
 assert.ok(await p.locator('.zone-grid').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('#scroll').getBoundingClientRect().bottom))
 for(const [key,[,list]] of Object.entries(zones)){
   const select='[data-zone="'+key+'"]',hashes=new Set()
   for(const id of Object.keys(list)){
     await p.selectOption(select,id)
     assert.equal((await draft()).data.parts[key],id)
     const hash=await checksum()
     hashes.add(hash)
     samples.push({group:key,id,hash})
   }
   assert.equal(hashes.size,Object.keys(list).length,key)
   console.log('PASS distinct cuts',key,hashes.size)
   await p.selectOption(select,'auto')
 }
 await click('.beard-cards [data-id=patrol]')
 await p.selectOption('[data-zone=patch]','bar')
 await p.selectOption('[data-zone=goatee]','point')
 await p.locator('#n-beardTail').fill('34');await p.press('#n-beardTail','Enter')
 await snap('mix')
 for(const [i,looks] of [[1,eyeLooks],[2,lipLooks]]){
   await click('#tabs [data-id="'+i+'"]');await p.waitForTimeout(450)
   if(i===1){
     const before=(await draft()).data.values
     const pairs=new Set()
     for(const [size,opening] of Object.entries(eyeSizes)){
       await click('[data-aperture="'+size+'"]')
       for(const [name,lid] of Object.entries(eyelids)){
         await click('[data-eyelid="'+name+'"]')
         pairs.add(await checksum())
         assert.deepEqual((await draft()).data.values,{...before,...lookValues(eyeSizes,opening),...lookValues(eyelids,lid)})
         assert.equal(await p.locator('[data-aperture].on').textContent(),size)
         assert.equal(await p.locator('[data-eyelid].on').textContent(),name)
       }
     }
     assert.equal(pairs.size,Object.keys(eyeSizes).length*Object.keys(eyelids).length)
     console.log('PASS independent eye size and lid combinations',pairs.size)
     const eyes=(await draft()).data.values,styles=new Set(),pairsOfRows=new Set()
     await p.getByRole('button',{name:'调睫毛',exact:true}).click()
     await p.waitForTimeout(420)
     for(const [name,lash] of Object.entries(lashLooks)){
       await click('[data-lashes="'+name+'"]')
       styles.add(await checksum())
       const full={...eyes,...lookValues(lashLooks,lash)}
       assert.deepEqual((await draft()).data.values,full)
       for(const [lowerName,lower] of Object.entries(lowerLashLooks)){
         await click('[data-lower-lashes="'+lowerName+'"]')
         pairsOfRows.add(await checksum())
         assert.deepEqual((await draft()).data.values,{...full,...lookValues(lowerLashLooks,lower)})
       }
     }
     assert.equal(styles.size,Object.keys(lashLooks).length)
     assert.equal(pairsOfRows.size,styles.size*Object.keys(lowerLashLooks).length)
     console.log('PASS distinct upper/lower lash combinations',pairsOfRows.size)
     await click('[data-lashes="纤长"]')
     await click('[data-lower-lashes="短疏"]')
     await p.getByRole('button',{name:'局部特写',exact:true}).click()
     await p.waitForTimeout(420)
     console.log('PASS distinct lash styles',styles.size)
   }
   const hashes=new Set()
   for(const name of Object.keys(looks)){
     await click('[data-look="'+name+'"]')
     const hash=await checksum()
     hashes.add(hash)
     samples.push({group:i===1?'eyeLooks':'lipLooks',id:name,hash})
   }
   assert.equal(hashes.size,Object.keys(looks).length)
   await click(i===1?'[data-look="上挑"]':'[data-look="似笑"]')
   await p.getByText(i===1?'调眼尖':'调嘴角',{exact:true}).click()
   await snap(i===1?'eyes':'mouth')
 }
 const mixed=(await draft()).data
 assert.equal(mixed.parts.patch,'bar')
 assert.equal(mixed.parts.goatee,'point')
 assert.equal(mixed.values.beardTail,34)
 await click('#save');await p.fill('#rename',testName)
 await p.locator('#story .ql-editor').fill('他在雨里等到天黑。')
 await click('#confirm');await p.waitForSelector('#savePanel',{state:'hidden'})
 saved=(await draft()).id
 const file=await (await p.request.get(url+'characters/'+saved)).json()
 assert.equal(file.story.ops[0].insert,'他在雨里等到天黑。\n')
 assert.deepEqual(validate(file),{...mixed,name:testName,story:file.story})
 await p.reload();await ready()
 assert.deepEqual((await draft()).data.parts,mixed.parts)
 await click('#save')
 assert.match(await p.innerText('#story'),/等到天黑/)
 await click('#cancelSave')
 const popup=p.waitForEvent('popup')
 await click('#preview')
 const game=await popup
 await game.waitForSelector('body[data-orbit=true] #stage[data-sculpt]',{timeout:30000})
 assert.equal(await game.getAttribute('body','data-portrait'),saved)
 await game.waitForTimeout(750)
 await game.screenshot({path:dir+'features-game.jpg',quality:94})
 await game.close()
 assert.deepEqual(errors,[])
 await writeFile(dir+'features.json',JSON.stringify(samples))
 console.log('PASS',Object.keys(eyeLooks).length+Object.keys(lipLooks).length,'feature starts, combined study, undo/redo, legacy, story and game preview')
}catch(e){
 console.log(errors);await snap('failure');throw e
}finally{
 await browser.close()
 if(/^[a-f0-9-]{36}$/.test(saved)){
   const file=new URL('./characters/'+saved+'.json',import.meta.url)
   if(JSON.parse(await readFile(file)).name===testName)await unlink(file)
 }
}
