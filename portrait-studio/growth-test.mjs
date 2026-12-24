import {strict as assert} from 'node:assert'
import {mkdir,readFile,unlink} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {initial,validate} from './schema.js'
import {growthIndex,distribution} from './follicles.js'

const legacy=initial()
for(const key of growthIndex.keys())delete legacy.values[key]
assert.deepEqual(validate(legacy),initial())
for(const [key,region] of growthIndex){
 const data=initial()
 data.values[key]=100
 assert.equal(validate(data).values[key],100)
 data.values[key]=101
 assert.throws(()=>validate(data))
 if(key.endsWith('Scatter'))continue
 // Neutral mesh coordinates. A left edit must never reach a right follicle.
 const base={grey:.34,beardGrey:.35},edit={...base,[key]:1}
 const x=region.side==='Left'?-33:33
 const y=region.brow?97:-12
 assert.deepEqual(distribution(edit,region.brow)(x,y,region.index),distribution(base,region.brow)(x,y,region.index))
}
const dir='E:/temp/Pineveil/Studio/facial-hair/'
await mkdir(dir,{recursive:true})
const host='http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051)+'/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1460,height:970}})
const errors=[],name='growth-check-'+Date.now()
let saved
function watch(page){
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,340))})
}
watch(p)
const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
const click=label=>p.getByRole('button',{name:label,exact:true}).click()
const edit=async(key,n)=>{
 const input=p.locator('#n-'+key)
 await input.fill(String(n))
 await input.press('Enter')
 assert.equal((await draft()).data.values[key],n)
}
const shot=async(label,top=true)=>{
 if(top)await p.locator('#growthShelf').evaluate(el=>el.scrollIntoView({block:'start'}))
 await p.mouse.move(1,1)
 await p.waitForTimeout(550)
 await p.screenshot({path:dir+label+'.jpg',quality:96})
}
async function ready(){
 await p.waitForSelector('body[data-ready=true]')
 await p.click('#freeze')
}
try{
 const fields=await (await p.request.get(host+'studio-fields.json')).json()
 assert.ok([...growthIndex.keys()].every(k=>fields.includes(k)))
 await p.goto(host+'?view=whiskers')
 await ready()
 await p.click('.beard-cards [data-id=clean]')
 await click('启用上唇')
 assert.equal((await draft()).data.parts.whiskers,'dense')
 await p.click('.beard-cards [data-id=boxed]')
 await click('左右分区')
 await edit('moustacheLeftDensity',-89)
 assert.equal((await draft()).data.values.moustacheRightDensity,0)
 await click('左复制到右')
 assert.equal((await draft()).data.values.moustacheRightDensity,-89)
 await p.click('#undo')
 assert.equal((await draft()).data.values.moustacheRightDensity,0)
 await p.click('#redo')
 assert.equal((await draft()).data.values.moustacheRightDensity,-89)
 await click('左右联调')
 await edit('moustacheLeftLength',35)
 assert.equal((await draft()).data.values.moustacheRightLength,35)
 await click('还原本区')
 assert.equal((await draft()).data.values.moustacheLeftLength,0)
 assert.equal((await draft()).data.values.moustacheRightDensity,0)
 await click('右侧')
 for(const title of ['深黑密实','稀疏断续','星点花白','两鬓斑白']){
   await click(title)
   assert.ok((await draft()).data.values.jawTuftLeftDensity|| (await draft()).data.values.jawTuftLeftSilver)
 }
 await click('换个散布')
 await p.fill('#paramSearch','右上唇灰白比例')
 await p.press('#paramSearch','Enter')
 await edit('moustacheRightSilver',32)
 await edit('moustacheRightClump',45)
 await shot('whiskers')
 await p.click('#tabs [data-id="1"]')
 await click('调眉毛')
 for(const title of ['自然浓眉','眉尾渐淡','断续细眉','霜眉','自然浓眉'])await click(title)
 await p.click('[data-area=browEnd]')
 await click('左侧')
 await edit('browEndLeftSilver',54)
 await edit('browEndLeftClump',51)
 await edit('browEndLeftComb',-16.5)
 await click('换个散布')
 await shot('brows')
 const before=(await draft()).data
 assert.equal(before.values.moustacheRightSilver,32)
 assert.equal(before.values.browEndRightSilver,0)
 assert.notEqual(before.values.browScatter,0)
 assert.notEqual(before.values.beardScatter,0)
 await p.click('#save')
 await p.fill('#rename',name)
 await p.click('#confirm')
 await p.waitForSelector('#savePanel',{state:'hidden'})
 saved=(await draft()).id
 const record=await (await p.request.get(host+'characters/'+saved)).json()
 assert.deepEqual(record.values,before.values)
 await p.goto(host+'?view=brows')
 await ready()
 assert.deepEqual((await draft()).data.values,before.values)
 await click('回到面部')
 await shot('portrait',false)
 const popup=p.waitForEvent('popup')
 await p.click('#preview')
 const game=await popup
 watch(game)
 await game.waitForSelector('body[data-orbit=true] #stage[data-sculpt]',{timeout:40000})
 assert.equal(await game.getAttribute('body','data-portrait'),saved)
 await game.waitForTimeout(650)
 await game.screenshot({path:dir+'preview.jpg',quality:95})
 await game.close()
 assert.deepEqual(errors,[])
 console.log('PASS',growthIndex.size,'fields, unilateral edits, copy, linking, presets, search, undo, redo, legacy, disk, reload and in-game preview')
}catch(e){
 await p.screenshot({path:dir+'failure.jpg'})
 console.error(errors.slice(0,4))
 throw e
}finally{
 await browser.close()
 if(/^[a-f0-9-]{36}$/.test(saved)){
   const file=new URL('./characters/'+saved+'.json',import.meta.url)
   if(JSON.parse(await readFile(file)).name===name)await unlink(file)
 }
}
