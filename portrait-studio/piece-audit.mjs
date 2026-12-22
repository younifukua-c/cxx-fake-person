// Exhaust each exposed field on each design with no other accessory hiding it.
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {writeFile} from 'node:fs/promises'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await b.newPage({viewport:{width:580,height:580}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
 await p.goto('http://127.0.0.1:2051/?thumb')
 const rows=await p.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {initial}=await import('/studio/schema.js')
   const {pieces,slots}=await import('/studio/ornaments.js')
   const {fitFields}=await import('/studio/jewel-fit.js')
   document.body.innerHTML='<canvas style="width:580px;height:580px"></canvas>'
   const canvas=document.querySelector('canvas'),view=await createView(canvas)
   const dst=document.createElement('canvas')
   dst.width=dst.height=580
   const ctx=dst.getContext('2d',{willReadFrequently:true})
   const sample=async data=>{
     await view.apply(data)
     view.draw()
     ctx.clearRect(0,0,580,580)
     ctx.drawImage(canvas,0,0)
     return ctx.getImageData(0,0,580,580).data
   }
   // Even repeated draws with no edits can vary by 1-3 channel levels
   // through the transparent lenses. Verify the mesh itself exactly too.
   function diff(a,b,threshold=4){
     let n=0
     for(let i=0;i<a.length;i+=4){
       if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]))>=threshold)n++
     }
     return n
   }
   function geometry(slot){
     const buffers=[]
     view.actor.face.getObjectByName(slot).traverse(o=>{
       if(!o.isMesh)return
       buffers.push(o.matrixWorld.elements.slice(),o.geometry.attributes.position.array.slice(),o.geometry.attributes.normal.array.slice())
       if(o.geometry.index)buffers.push(o.geometry.index.array.slice())
     })
     return buffers
   }
   const rows=[]
   for(const [kind,options] of Object.entries(pieces)){
     const slot=slots(kind,'right')[0],data=initial()
     data.parts.hair='none'
     await view.apply(data)
     view.frame(({specs:'frames',brow:'eyes',nose:'noseDetail'})[kind]||'rightJewel',true)
     const empty=await sample(data)
     for(const [id,title] of Object.entries(options)){
       data.parts[slot]=id
       const base=await sample(data)
       const before=geometry(slot),offset=rows.length
       if(!diff(base,empty))throw Error('不可见 '+title)
       for(const [key,name] of fitFields(kind,id)){
         data.fitting[slot][key]=-100
         const lo=await sample(data)
         data.fitting[slot][key]=100
         const hi=await sample(data)
         data.fitting[slot][key]=0
         rows.push({kind,title,id,name,key,min:diff(lo,base),max:diff(hi,base),span:diff(lo,hi)})
       }
       const restored=await sample(data),after=geometry(slot)
       if(!before.length||before.length!==after.length||before.some((a,j)=>a.length!==after[j].length||a.some((x,k)=>x!==after[j][k])))throw Error('网格还原有差异 '+title)
       const drift=diff(restored,base),raw=diff(restored,base,1)
       for(const r of rows.slice(offset))Object.assign(r,{drift,raw})
     }
   }
   return rows
 })
 await writeFile('E:/temp/Pineveil/Studio/per-piece.json',JSON.stringify(rows,null,2))
 assert.deepEqual(errors,[])
 assert.deepEqual(rows.filter(x=>!x.min||!x.max||!x.span||x.drift),[])
 console.log('PASS',rows.length,'style/field pairs: endpoints, visual reset and exact shape restoration')
}finally{await b.close()}
