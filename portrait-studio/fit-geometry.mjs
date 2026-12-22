// Check both sides of every weld, each endpoint and distortion against LOD0.
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage()
 await p.goto('http://127.0.0.1:2051/?thumb')
 const {failed,worst,checked}=await p.evaluate(async()=>{
   const {bindBody}=await import('/studio/fitting-shape.js')
   const {initial,sections}=await import('/studio/schema.js')
   const {appearance}=await import('/studio/identity.js')
   const {BufferAttribute}=await import('/three/three.module.js')
   const data=await (await fetch('/cache/fit.json')).json()
   const {shape}=bindBody(data)
   const position=new BufferAttribute(new Float32Array(data.xyz.length),3)
   const draft=initial(),v=appearance(draft)
   shape(v,position)
   const base=position.array.slice()
   const list=[],first=new Map()
   data.source.forEach((id,k)=>{
     if(first.has(id))list.push([first.get(id)*3,k*3])
     else first.set(id,k)
   })
   const failed=[],stats=[]
   const {index}=data
   function dist(a,b,c){
     return Math.hypot(a[b]-a[c],a[b+1]-a[c+1],a[b+2]-a[c+2])
   }
   const lengths=index.map((a,i)=>dist(base,a*3,index[i%3===2?i-2:i+1]*3))
   function check(name,params){
     shape(params,position)
     const points=position.array
     if(!points.every(Number.isFinite)||!points.some((v,i)=>Math.abs(base[i]-v)>.001))failed.push(name+' inactive')
     if(list.some(([a,b])=>dist(points,a,b)>.0001))failed.push(name+' seam')
     let longest=0,where,collapsed=0
     for(let i=0;i<index.length;i++){
       const k=3*index[i]
       const ratio=dist(points,k,3*index[i%3===2?i-2:i+1])/Math.max(lengths[i],.1)
       if(lengths[i]>.1&&ratio<.15)collapsed++
       if(ratio>longest){longest=ratio;where=k}
     }
     if(longest>4)failed.push(name+' overstretch')
     if(collapsed)failed.push(name+' collapsed '+collapsed)
     stats.push([name,+longest.toFixed(2),data.xyz.slice(where,where+3).map(Math.round)])
   }
   for(const i of [5,7])for(const [k] of sections[i][2]){
     if(['handTone','handAge'].includes(k))continue
     for(const sign of [-1,1])check(k+sign,{...v,[k]:sign})
   }
   for(const gender of ['male','female'])for(const sign of [-1,1]){
     const all=initial()
     all.parts.gender=gender
     for(const i of [5,7])for(const [k] of sections[i][2])all.values[k]=sign*100
     check(gender+sign,appearance(all))
   }
   return {failed,worst:stats.sort((a,b)=>b[1]-a[1]).slice(0,8),checked:stats.length}
 })
 console.log(checked,'geometry checks',worst)
 assert.deepEqual(failed,[])
}finally{await browser.close()}
