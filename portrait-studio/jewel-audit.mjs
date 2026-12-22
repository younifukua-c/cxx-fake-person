// Exercise every independent size/shape control, including both sides,
// with the UI's live camera paused and the actual garment visible.
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {writeFile} from 'node:fs/promises'
import {shapeValues} from './jewel-fit.js'
import {groups,slots} from './ornaments.js'
import {initial,validate} from './schema.js'
const dir='E:/temp/Pineveil/Studio/'
const invalid=initial()
invalid.fitting.ear_right.size=199
assert.throws(()=>validate(invalid))
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1300,height:860}})
const errors=[],rows=[]
p.setDefaultTimeout(14000)
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,460))})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const click=q=>p.click(q)
const wait=()=>p.waitForTimeout(420)
const image=id=>p.screenshot({path:dir+'shape-'+id+'.jpg',quality:94})
const fit=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.fitting)
const change=async (k,n)=>{await p.fill('#n-gem-'+k,String(n));await p.press('#n-gem-'+k,'Enter')}
try{
 await p.goto('http://127.0.0.1:2051/?view=accessories')
 await p.waitForSelector('body[data-ready=true]');await click('#freeze')
 for(const [kind,item] of Object.entries({ear:'teardrop',cuff:'crest',specs:'aviator',nose:'beaded',brow:'bar'})){
   await click('[data-category="'+kind+'"]')
   if(kind!=='specs')await click('[data-side=both]')
   await click('[data-piece="'+item+'"]');await click('[data-adjust=shape]')
   for(const slot of slots(kind,'both')){
     if(kind!=='specs')await click('[data-side="'+slot.split('_')[1]+'"]')
     await wait()
     const results=await p.evaluate(async slot=>{
       const c=document.createElement('canvas'),canvas=document.querySelector('#portrait')
       c.width=canvas.width;c.height=canvas.height
       const ctx=c.getContext('2d',{willReadFrequently:true})
       const frame=async()=>{
         for(let j=0;j<4;j++)await new Promise(requestAnimationFrame)
         ctx.clearRect(0,0,c.width,c.height)
         ctx.drawImage(canvas,0,0)
         return ctx.getImageData(0,0,c.width,c.height).data
       }
       const diff=(a,b,threshold=4)=>{
         let n=0
         for(let i=0;i<a.length;i+=4){
           if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]))>=threshold)n++
         }
         return n
       }
       const start=await frame(),rows=[]
       for(const s of document.querySelectorAll('.fitJewels input[type=range]')){
         const key=s.id.slice(6)
         function assign(n){
           s.value=n
           for(const type of ['input','change'])s.dispatchEvent(new Event(type,{bubbles:true}))
           const fit=JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.fitting
           if(fit[slot][key]!==n||Object.keys(fit).some(k=>slot!==k&&Object.values(fit[k]).some(Boolean)))throw Error('side mismatch '+slot+' '+key)
         }
         assign(-100);const lo=await frame()
         assign(100);const hi=await frame()
         s.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))
         const restored=await frame()
         const current=JSON.parse(localStorage.getItem('pineveil.studio.draft.1')).data.fitting
         if(current[slot][key]!==0||Number(s.value)!==0)throw Error('reset '+slot+'.'+key)
         rows.push({slot,key,name:s.labels[0].innerText,min:diff(start,lo),max:diff(start,hi),span:diff(lo,hi),drift:diff(start,restored),raw:diff(start,restored,1)})
       }
       return rows
     },slot)
     console.log(groups[kind],slot,results.length,results.filter(x=>!x.min||!x.max||x.drift))
     rows.push(...results)
     assert.deepEqual(await fit(),shapeValues())
   }
   if(kind==='ear'||kind==='specs'){
     if(kind==='ear'){
       await click('[data-side=both]');await change('size',48)
       assert.equal((await fit()).ear_left.size,48);assert.equal((await fit()).ear_right.size,48)
       await change('aspect',19);await change('drop',31);await change('twist',-19)
     }else{
       await change('curve',-75);await change('gauge',64);await change('lift',57);await change('tall',-26)
     }
     await wait();await image(kind)
     await click('[data-reset-fit]');assert.deepEqual(await fit(),shapeValues())
     await click('#undo');assert.notDeepEqual(await fit(),shapeValues())
     await click('#redo');assert.deepEqual(await fit(),shapeValues())
   }
   await click('#clear')
 }
 const keys=Object.entries(shapeValues()).flatMap(([slot,v])=>Object.keys(v).map(k=>slot+'.'+k))
 assert.deepEqual(rows.map(r=>r.slot+'.'+r.key).sort(),keys.sort())
 assert.deepEqual(rows.filter(r=>!r.min||!r.max||!r.span||r.drift),[])
 assert.deepEqual(errors,[])
 console.log('PASS',rows.length,'shape controls and independent sides')
}catch(e){await image('failure');console.log(errors);throw e}
finally{
 await writeFile(dir+'jewel-sliders.json',JSON.stringify(rows,null,2))
 await browser.close()
}
