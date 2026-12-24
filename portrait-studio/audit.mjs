// Exercise the live controls at both ends of their range, via the same
// DOM events as the user. Pause animation and compare only canvas pixels.
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {writeFile,readFile,unlink} from 'node:fs/promises'
import {ids,initial,sections,validate} from './schema.js'
import {growthIndex,beardAreas,browAreas,sides,metrics} from './follicles.js'
const root='E:/temp/Pineveil/Studio/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1160,height:760}})
const errors=[],rows=[],chosen=process.argv.slice(2)
const hairOnly=chosen.includes('--growth')
const label='audit-'+Date.now()
let record
const origin='http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051)+'/'
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const tab=async i=>{await p.click('#tabs [data-id="'+i+'"]');await p.waitForTimeout(390)}
const beards=async()=>{await p.getByRole('button',{name:'胡须',exact:true}).click();await p.waitForTimeout(390)}
const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')))
async function ready(){await p.waitForSelector('body[data-ready=true]');await p.click('#freeze')}
async function* groups(brow){
 const regions=brow?browAreas:beardAreas
 for(const [id] of regions)for(const [side,label] of sides){
   await p.click('[data-area="'+id+'"]')
   await p.locator('.growth-sides').getByText(label+'侧',{exact:true}).click()
   const keys=metrics(brow).map(([key])=>id+side+key)
   if(side==='Left'&&regions[0][0]===id)keys.push(brow?'browScatter':'beardScatter')
   yield keys
 }
}
try{
 await p.goto(origin);await ready()
 if(await p.getAttribute('#fit','aria-pressed')==='true')await p.click('#fit')
 await p.evaluate(()=>{
   const canvas=document.querySelector('#portrait'),c=document.createElement('canvas')
   c.width=canvas.width;c.height=canvas.height
   const ctx=c.getContext('2d',{willReadFrequently:true})
   window.capture=async()=>{
      for(let n=0;n<4;n++)await new Promise(requestAnimationFrame)
      ctx.clearRect(0,0,c.width,c.height)
      ctx.drawImage(canvas,0,0)
      return ctx.getImageData(0,0,c.width,c.height).data
   }
   window.delta=(a,b)=>{
     let changed=0,visible=0,peak=0
     for(let i=0;i<a.length;i+=4){
       const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]))
       if(!d)continue
       changed++;if(d>=4)visible++
       peak=Math.max(peak,d)
     }
     return {changed,visible,peak}
   }
   window.setRange=(id,value)=>{
     const s=document.querySelector('#s-'+id)
     s.scrollIntoView({block:'nearest'})
     s.value=String(value)
     for(const e of ['input','change'])s.dispatchEvent(new Event(e,{bubbles:true}))
     if(+document.getElementById('n-'+id).value!==value||
        JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.values[id]!==value)throw Error(id+' control mismatch')
   }
 })
 for(const [i,[name]] of sections.entries()){
   if(hairOnly?![1,3].includes(i):chosen.length&&!chosen.includes(String(i)))continue
   await tab(i)
   if(i===5){await p.click('[data-choice=side]');await p.waitForTimeout(370)}
   const measure=keys=>p.evaluate(async ([i,keys])=>{
     let baseline=await window.capture()
     const out=[]
     // Under GPU contention the frame finishing a camera move can arrive
     // after the wall-clock delay. Still demand two identical baselines.
     let stable=0,diff
     for(let i=0;i<12;i++){
       const next=await window.capture()
       diff=window.delta(baseline,next)
       stable=!diff.changed&&next.some(c=>c!==0)?stable+1:0
       baseline=next
       if(stable>=2)break
     }
     if(!baseline.some(c=>c!==0))throw Error('Canvas empty')
     if(stable<2)throw Error('Camera or pose still moving '+JSON.stringify(diff))
     for(const s of document.querySelectorAll('input[type=range][id^="s-"]')){
       const key=s.id.slice(2),name=s.labels[0].innerText
       if(!keys&&s.closest('#growthShelf'))continue
       if(i!==0&&s.closest('#identity'))continue
       const detail=['neck','neckY','occiput','larynx','larynxY','larynxWidth']
       if(keys?!keys.includes(key):detail.includes(key))continue
       const original=+s.value
       window.setRange(key,+s.min)
       const min=await window.capture()
       window.setRange(key,+s.max)
       const max=await window.capture()
       s.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))
       let reset=await window.capture()
       // Wait for a late shadow pass without discarding even one differing pixel.
       for(let n=0;n<3&&window.delta(baseline,reset).changed;n++)reset=await window.capture()
       if(+s.value!==original)throw Error(key+' reset')
       out.push({key,name,min:window.delta(baseline,min),max:window.delta(baseline,max),span:window.delta(min,max),drift:window.delta(baseline,reset).changed})
     }
     return out
   },[i,keys])
   const result=hairOnly?[]:await measure(null)
   if(i===3){
     await beards()
     if(!hairOnly)result.push(...await measure(null))
   }
   if(i===1||i===3){
     // Give the grey distribution a mixed base and expose all beard zones.
     if(i===1){
       await tab(3)
       await p.evaluate(()=>window.setRange('grey',42))
       await tab(1)
     }else{
       await p.click('.beard-cards [data-id=boxed]')
       await p.evaluate(()=>window.setRange('beardGrey',38))
     }
     for await(const keys of groups(i===1)){
       const set=await measure(keys)
       assert.equal(set.length,keys.length)
       result.push(...set)
       console.log('measured',keys[0],set.filter(x=>!x.span.visible||x.drift).map(x=>x.key))
     }
     if(i===1){
       await tab(3)
       await p.evaluate(()=>window.setRange('grey',0))
     }else{
       await p.evaluate(()=>window.setRange('beardGrey',0))
       await p.click('.beard-cards [data-id=ranger]')
     }
   }
   if(i===0){
     await p.getByText('暂隐头发',{exact:true}).click()
     await p.click('[data-choice=side]');await p.waitForTimeout(420)
     result.push(...await measure(['occiput']))
   }
   if(i===5){
     await p.getByRole('button',{name:'颈部',exact:true}).click();await p.waitForTimeout(420)
     result.push(...await measure(['larynx','larynxY','larynxWidth']))
     await p.click('#fit');await p.waitForSelector('#fit[aria-pressed=true]')
     await p.getByRole('button',{name:'颈部',exact:true}).click();await p.waitForTimeout(420)
     result.push(...await measure(['neck','neckY']))
     await p.click('#fit');await p.waitForSelector('#fit[aria-pressed=false]')
   }
   console.log(name,result.length,'unresponsive',result.filter(x=>!x.min.changed||!x.max.changed||x.drift).map(x=>x.key))
   rows.push(...result)
   await writeFile(root+'controls'+chosen.join('')+'.json',JSON.stringify(rows,null,2))
 }
 if(hairOnly)assert.deepEqual(rows.map(r=>r.key).sort(),[...growthIndex.keys()].sort())
 if(chosen.length===0){
   assert.deepEqual(rows.map(r=>r.key).sort(),ids.slice().sort())
   // Enter a different non-zero number per field, save through the UI,
   // compare disk, reload, then open the record from the library.
   const expected=initial()
   for(let i=0;i<sections.length;i++){
     await tab(i)
     const setFields=()=>p.evaluate(i=>{
       const out={}
       for(const box of document.querySelectorAll('.row input[type=number]')){
         if(i!==0&&box.closest('#identity'))continue
         const k=box.id.slice(2),v=k==='years'?51:(k.length%2?-1:1)*(4+k.length)
         box.value=v;box.dispatchEvent(new Event('change',{bubbles:true}));out[k]=v
       }
       return out
     },i)
     Object.assign(expected.values,await setFields())
     if(i===3){
       await beards()
       Object.assign(expected.values,await setFields())
     }
     if(i===1||i===3)for await(const keys of groups(i===1)){
       Object.assign(expected.values,await p.evaluate(keys=>Object.fromEntries(keys.map(k=>{
         const v=13+k.length
         window.setRange(k,v)
         return [k,v]
       })),keys))
     }
   }
   assert.deepEqual((await draft()).data,expected)
   await p.click('#save');await p.fill('#rename',label);await p.click('#confirm')
   await p.waitForSelector('#savePanel',{state:'hidden'})
   record=(await draft()).id;expected.name=label
   const disk=await (await p.request.get(origin+'characters/'+record)).json()
   assert.deepEqual(validate(disk),expected)
   await p.reload();await ready();assert.deepEqual((await draft()).data,expected)
   await p.click('#reset')
   const reset=await draft()
   assert.deepEqual(reset.data,{...reset.basis,name:label})
   if(JSON.stringify(reset.data)!==reset.saved)await p.click('#undo')
   await p.click('#library')
   await p.locator('#saved button').filter({hasText:label}).click()
   await p.click('#editRecord')
   await p.waitForSelector('#files',{state:'hidden'})
   assert.deepEqual((await draft()).data,expected)
   console.log('PASS nonzero numbers, disk, reload and open',ids.length)
 }
 assert.deepEqual(errors,[])
 const fail=rows.filter(x=>!x.min.visible||!x.max.visible||!x.span.visible||x.drift)
 console.log('Weakest endpoints',rows.slice().sort((a,b)=>Math.min(a.min.visible,a.max.visible)-Math.min(b.min.visible,b.max.visible)).slice(0,10).map(r=>[r.key,r.min.visible,r.max.visible]))
 assert.deepEqual(fail.map(r=>r.key),[])
 console.log('PASS',rows.length,'sliders, both limits and exact reset')
}finally{
 await browser.close()
 if(/^[a-f0-9-]{36}$/.test(record)){
   const f=new URL('./characters/'+record+'.json',import.meta.url)
   if(JSON.parse(await readFile(f)).name===label)await unlink(f)
 }
}
