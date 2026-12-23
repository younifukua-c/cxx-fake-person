// Check both sides of every weld, each endpoint and distortion against LOD0.
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage()
 await p.goto('http://127.0.0.1:'+(process.env.PINEVEIL_STUDIO_PORT==='2052'?2052:2051)+'/?thumb')
 const {failed,worst,checked,chest}=await p.evaluate(async()=>{
   const {bindBody}=await import('/studio/fitting-shape.js')
   const {initial,sections}=await import('/studio/schema.js')
   const {appearance}=await import('/studio/identity.js')
   const {builds,buildValues}=await import('/studio/build-presets.js')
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
   // The neck remains on the head mesh even in training clothes. Measure
   // the actual sculpted vertices, not the torso below the collar seam.
   const {portrait}=await import('/studio/model.js')
   const actor=await portrait(false,true)
   await actor.apply(draft)
   const face=actor.face.geometry.attributes.position.array,neutral=face.slice()
   const throat=new Set(['larynx','larynxY','larynxWidth'])
   for(const i of [5,7])for(const [k] of sections[i][2]){
     if(['handTone','handAge'].includes(k))continue
     if(throat.has(k)){
       for(const sign of [-1,1]){
         await actor.apply({...draft,values:{...draft.values,[k]:sign*100}})
         let delta=0
         for(let j=2;j<face.length;j+=3)delta=Math.max(delta,Math.abs(face[j]-neutral[j]))
         if(!(delta>.1&&delta<12))failed.push(k+sign+' throat displacement '+delta)
       }
       await actor.apply(draft)
       if(!face.every((n,i)=>n===neutral[i]))failed.push(k+' did not reset')
       continue
     }
     // Fit receives appearance(), including the multi-region build slider.
     for(const sign of [-1,1])check(k+sign,appearance({...draft,values:{...draft.values,[k]:sign*100}}))
   }
   for(const gender of ['male','female'])for(const sign of [-1,1]){
     const all=initial()
     all.parts.gender=gender
     for(const i of [5,7])for(const [k] of sections[i][2])all.values[k]=sign*100
     check(gender+sign,appearance(all))
   }
   for(const key of Object.keys(builds)){
     const values={...draft.values,...buildValues(key)}
     if(key!=='匀称')check(key,appearance({...draft,values}))
   }
   const shirt=actor.neck.parent.children.find(o=>o.userData.part==='shirt')
   async function widths(values){
     await actor.apply({...draft,values:{...draft.values,...values}})
     const pos=shirt.geometry.attributes.position
     return [90,235,294].map(y=>{
       let width=0
       for(let i=0;i<pos.count;i++)if(Math.abs(pos.getY(i)-y)<13)
         width=Math.max(width,Math.abs(pos.getX(i))*shirt.parent.scale.x)
       return Math.round(2*width)
     })
   }
   const slim=await widths({adiposity:-25}),full=await widths({adiposity:66}),gut=await widths({gut:80})
   const normal=await widths({})
   if(!full.every((w,i)=>w>normal[i]&&normal[i]>slim[i]))failed.push('incomplete upper body growth')
   if(full[1]<full[0]*.91||full[2]<full[0]*.91)failed.push('narrow upper ribs')
   if(gut[2]!==normal[2])failed.push('belly alters shoulder width')
   return {failed,worst:stats.sort((a,b)=>b[1]-a[1]).slice(0,8),checked:stats.length+2*throat.size,
     chest:{slim,normal,full,gut}}
 })
 console.log(checked,'geometry checks',worst)
 console.log('Shirt widths at waist, ribs and upper chest',chest)
 assert.deepEqual(failed,[])
}finally{await browser.close()}
