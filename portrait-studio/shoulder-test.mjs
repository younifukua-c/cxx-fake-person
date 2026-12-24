import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'

assert.match(process.env.TEMP||'',/^E:[/\\]/i)
const origin='http://127.0.0.1:2051/'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({viewport:{width:1440,height:860}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,450))})
 await p.goto(origin+'?thumb')
 const report=await p.evaluate(async()=>{
   const {portrait}=await import('/studio/model.js')
   const {fitting}=await import('/studio/fitting.js')
   const {appearance}=await import('/studio/identity.js')
   const {validate}=await import('/studio/schema.js')
   const {armKeys}=await import('/studio/arm-shape.js')
   const {referenceStudy}=await import('/studio/profile-studies.js')
   const data=referenceStudy('yun')
   for(const key of armKeys)delete data.values[key]
   const draft=validate(data)
   for(const key of armKeys)if(draft.values[key]!==0)throw Error('Missing default '+key)
   const actor=await portrait(false,true)
   const fit=await fitting(actor)
   const {edge}=await (await fetch('/cache/fit.json')).json()
   const spine=actor.head.parent.parent
   const person={memory:{state:{seconds:0,patience:0}},effect:{fingers:5}}
   const pointKey=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)].join(',')
   async function sample(values){
     const doc=validate({...draft,values:{...draft.values,...values}})
     await actor.apply(doc)
     fit.apply(appearance(doc),doc.parts)
     actor.pose(person,1,0,false,0,0)
     actor.root.updateMatrixWorld(true)
     const {position,normal}=fit.model.geometry.attributes
     const {fitPosition,fitNormal}=actor.face.geometry.attributes
     // The weight must be 1 on both copies of the seam in pelvis space.
     const border=new Map(edge.map(([i])=>[pointKey(position,i),pointKey(normal,i)]))
     if(border.size!==92)throw Error('Bad body loop')
     for(let i=0;i<fitPosition.count;i++){
       if(fitPosition.getW(i)!==1)continue
       const pt=pointKey(fitPosition,i)
       if(border.get(pt)===pointKey(fitNormal,i))border.delete(pt)
     }
     if(border.size)throw Error('Neck gap '+JSON.stringify(values)+' '+border.size)
     const coat=[]
     spine.traverse(o=>{
       if(!o.geometry?.attributes.tailoring&&o!==actor.coat)return
       coat.push(o.geometry.attributes.position.array.slice(),o.matrixWorld.elements.slice())
     })
     return {body:[position.array.slice()],coat}
   }
   function difference(a,b){
     let peak=0
     for(const [i,arr] of a.entries()){
       for(let j=0;j<arr.length;j++)peak=Math.max(peak,Math.abs(arr[j]-b[i][j]))
     }
     return peak
   }
   const failed=[],keys=['shoulders','slope',...armKeys]
   const initial=await sample({})
   for(const key of keys){
     const low=await sample({[key]:-100}),high=await sample({[key]:100})
     for(const layer of ['body','coat']){
       const change=difference(low[layer],high[layer])
       if(!Number.isFinite(change)||change<.01)failed.push([key,layer,change])
     }
   }
   const restored=await sample({})
   for(const layer of ['body','coat']){
     if(difference(initial[layer],restored[layer])>.0001)failed.push('reset '+layer)
   }
   return {fields:keys.length,poses:2+keys.length*2,failed}
 })
 console.log(report)
 assert.deepEqual(report.failed,[])
 await p.goto(origin)
 const ready=()=>p.waitForSelector('body[data-ready=true] #fit[aria-pressed=true]')
 await ready()
 await p.getByRole('button',{name:'俯看',exact:true}).click()
 const value=()=>p.inputValue('#s-shoulderY')
 assert.equal(await value(),'0')
 await p.fill('#n-shoulderY','35.7')
 await p.press('#n-shoulderY','Enter')
 assert.equal(await value(),'35.7')
 await p.click('#undo')
 assert.equal(await value(),'0')
 await p.click('#redo')
 assert.equal(await value(),'35.7')
 await p.click('#fit')
 await p.waitForSelector('#fit[aria-pressed=false]')
 await p.click('#fit')
 await ready()
 await p.reload()
 await ready()
 assert.equal(await value(),'35.7')
 assert.deepEqual(errors,[])
 console.log('PASS shoulder edits, 92 vertex and normal joins, clothing, undo, redo and draft reload')
}finally{await browser.close()}
