import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
import {studyParts,blendStudy} from './study-parts.js'
import {profileKeys,referenceStudy} from './profile-studies.js'
import {ids,sections,validate} from './schema.js'

const out='E:/temp/Pineveil/Studio/face-pair/'
for(const key of ['TEMP','TMP','TMPDIR'])assert.match(process.env[key],/^E:[/\\]/i)
const fields=studyParts.flatMap(g=>g.fields)
assert.equal(fields.length,new Set(fields).size)
assert.ok(fields.every(k=>ids.includes(k)))
const [a,b]=profileKeys.map(referenceStudy)
const labels=new Map(sections.flatMap(s=>s[2]).map(([k,label])=>[k,label]))
const report=['部位,参数,字段,'+a.name+','+b.name]
for(const group of studyParts){
 for(const k of group.fields)report.push([group.name,labels.get(k),k,a.values[k],b.values[k]].join(','))
 for(const t of [0,1,48,100]){
   const values={...a.values,...blendStudy(group,a.values,b.values,t)}
   assert.deepEqual(validate({...a,values}).values,values)
   for(const key of ids){
     if(!group.fields.includes(key)||t===0)assert.equal(values[key],a.values[key])
     else if(t===100)assert.equal(values[key],b.values[key])
   }
 }
}
await writeFile(out+'parts.csv','\ufeff'+report.join('\r\n'))
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({viewport:{width:1280,height:832}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))})
 const origin='http://127.0.0.1:2051/'
 const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data)
 await p.goto(origin+'?view=samples')
 await p.waitForSelector('body[data-ready=true] #part-s-cheekApron')
 await p.click('#freeze')
 const initial=await draft()
 const mix=p.locator('.mixPart input')
 const enter=async n=>mix.evaluate((input,value)=>{
   input.value=value
   for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
 },n)
 const expected=(doc,group,target,n)=>({...doc,values:{...doc.values,...blendStudy(group,doc.values,target.values,n)}})
 await enter(32);await enter(79)
 assert.deepEqual(await draft(),expected(initial,studyParts[0],a,79))
 assert.equal(await p.inputValue('#s-cheekApron'),await p.inputValue('#part-s-cheekApron'))
 await enter(0)
 assert.deepEqual(await draft(),initial)
 await p.click('#undo')
 assert.deepEqual(await draft(),expected(initial,studyParts[0],a,79))
 await p.click('#redo')
 assert.deepEqual(await draft(),initial)
 await p.locator('#part-n-cheekApron').fill('17.3')
 await p.locator('#part-n-cheekApron').press('Enter')
 assert.equal(await p.inputValue('#s-cheekApron'),'17.3')
 await p.locator('#s-cheekApron').press('ArrowRight')
 assert.equal(await p.inputValue('#part-n-cheekApron'),'17.4')
 await p.locator('.channels>div:first-child>button').click()
 assert.equal((await draft()).values.cheekApron,a.values.cheekApron)
 const capture=()=>p.evaluate(async()=>{
   const c=document.querySelector('#portrait'),copy=document.createElement('canvas')
   copy.width=416;copy.height=408
   for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)
   copy.getContext('2d').drawImage(c,0,0,416,408)
   return copy.toDataURL('image/png')
 })
 const pick=p.locator('.pickPart select')
 const button=p.locator('.donors button')
 for(const [i,group] of studyParts.entries()){
   await pick.selectOption(String(i))
   await p.waitForTimeout(335)
   await button.nth(0).click()
   const old=await draft()
   await enter(100)
   const first=expected(old,group,a,100)
   assert.deepEqual(await draft(),first)
   const before=await capture()
   await button.nth(1).click()
   await enter(100)
   assert.deepEqual(await draft(),expected(first,group,b,100))
   const after=await capture()
   assert.ok(after!==before,group.name+' 没有改变画面')
   if(group.fields.includes('browPinch'))await p.screenshot({path:out+'parts.jpg',quality:92})
   console.log(group.name,group.fields.length)
 }
 const combined=await draft()
 await p.reload()
 await p.waitForSelector('body[data-ready=true]')
 assert.deepEqual(await draft(),combined)
 assert.deepEqual(errors,[])
 console.log('PASS',studyParts.length,fields.length,'groups and values, preview, undo, redo and reload')
}finally{await browser.close()}
