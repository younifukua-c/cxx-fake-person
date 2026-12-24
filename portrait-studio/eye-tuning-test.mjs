// Render a cornea ID pass so lashes, brow motion and studio lighting cannot
// masquerade as a change in the visible opening. The other pass uses the
// unmodified portrait materials and the exact same pose and camera.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {initial,validate} from './schema.js'
import {eyeTuning} from './face-fields.js'

const legacy=initial()
for(const [id] of eyeTuning)delete legacy.values[id]
assert.deepEqual(validate(legacy),initial())
for(const key of ['TEMP','TMP','TMPDIR','INSPECTION_OUTPUT'])assert.match(process.env[key]||'',/^E:[/\\]/i)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:880,height:720}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-420))})
 await page.goto('http://127.0.0.1:2051/?thumb')
 const report=await page.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {referenceStudy}=await import('/studio/profile-studies.js')
   const {eyeTuning}=await import('/studio/face-fields.js')
   const {eyeSizes,lookValues}=await import('/studio/features.js')
   const canvas=document.createElement('canvas')
   canvas.style.cssText='position:fixed;left:0;top:0;width:880px;height:720px'
   document.body.replaceChildren(canvas)
   const view=await createView(canvas)
   const {face,head}=view.actor
   const pos=face.geometry.attributes.position
   const eyes=head.children.find(c=>c.geometry?.attributes.optical)
   const material=eyes.material,original=material.fragmentShader
   const diagnostic=original.replace('gl_FragColor=vec4(eye,1.);','gl_FragColor=vec4(0.,1.,0.,1.);')
   if(diagnostic===original)throw Error('Missing eye shader output')
   const crop=document.createElement('canvas'),sheet=document.createElement('canvas')
   crop.width=880;crop.height=250
   sheet.width=760;sheet.height=4*172
   const graph=crop.getContext('2d',{willReadFrequently:true}),proof=sheet.getContext('2d')
   function readOpening(t){
     material.fragmentShader=diagnostic
     material.needsUpdate=true
     view.draw(t)
     graph.drawImage(canvas,0,-260)
     const {data}=graph.getImageData(0,0,crop.width,crop.height)
     return [0,440].map(start=>{
       let area=0,height=0
       for(let x=start;x<start+440;x++){
         let h=0
         for(let i=4*x;i<data.length;i+=4*crop.width)if(data[i+1]>180&&data[i]<100)h++
         area+=h;height=Math.max(height,h)
       }
       return {area,height}
     })
   }
   const round=lookValues(eyeSizes,eyeSizes['圆大眼'])
   const samples=[{},round,{...round,lidGap:100,eyeOpen:100},{...round,lidGap:100,eyeOpen:100}]
   const failed=[],stats=[]
   for(const key of ['yun','leon']){
     const doc=referenceStudy(key)
     const change=async values=>view.apply({...doc,values:{...doc.values,...values}})
     await change(round)
     const base=pos.array.slice()
     for(const [id] of eyeTuning){
       await change({...round,[id]:-100})
       const previous=pos.array.slice()
       await change({...round,[id]:100})
       let left=0,right=0
       for(let i=0;i<pos.count;i++){
         const k=i*3
         const d=Math.hypot(pos.array[k]-previous[k],pos.array[k+1]-previous[k+1],pos.array[k+2]-previous[k+2])
         if(pos.getX(i)>0)left=Math.max(left,d)
         else right=Math.max(right,d)
       }
       if(!(left>.5||right>.5)||!Number.isFinite(left+right))failed.push([id,key,left,right])
       if(id.endsWith('Left')&&right>.001||id.endsWith('Right')&&left>.001)failed.push('side '+id)
     }
     await change(round)
     if(!pos.array.every((n,i)=>n===base[i]))failed.push('reset '+key)
     let last
     for(const [index,values] of samples.entries()){
       const blink=index===3,t=blink?1.508:5.2
       await change(values)
       view.frame('eyes',true)
       if(key==='yun'){
         material.fragmentShader=original;material.needsUpdate=true
         view.draw(t)
         proof.drawImage(canvas,60,300,760,172,0,index*172,760,172)
       }
       const reading=readOpening(t)
       for(const [eye,r] of reading.entries()){
         if(blink){
           if(face.morphTargetInfluences[0]<.99||r.area>8)failed.push([key,'blink',eye,r])
         }else if(last&&r.area<last[eye].area*1.07)failed.push([key,'opening',eye,index,r])
       }
       stats.push([key,index,...reading.map(s=>s.height)])
       last=reading
     }
   }
   return {stats,failed,proof:sheet.toDataURL('image/jpeg',.96)}
 })
 await writeFile(process.env.INSPECTION_OUTPUT+'/eye-tuning.jpg',Buffer.from(report.proof.split(',')[1],'base64'))
 console.log('Screen heights in pixels',report.stats)
 assert.deepEqual(report.failed,[])
 assert.deepEqual(errors,[])
 console.log('PASS',eyeTuning.length,'controls per face, side isolation, restore, visible aperture and blink')
}finally{await browser.close()}
