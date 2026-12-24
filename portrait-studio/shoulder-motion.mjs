// Exercise the actual studio shaders, including the matrix uploaded for
// every welded vertex, during an orbit at the normal idle animation rate.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'

const out=process.env.INSPECTION_OUTPUT
assert.match(out||'',/^E:[/\\]/i)
assert.match(process.env.TEMP||'',/^E:[/\\]/i)
const record=process.argv.includes('--record')
const browser=await chromium.launch({headless:true,channel:'chrome'})
let encoder
try{
 const page=await browser.newPage({viewport:{width:960,height:720}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-800))})
 await page.goto('http://127.0.0.1:2051/?thumb')
 const file=out+'/shoulder-motion'
 if(record){
   encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg',
     '-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-preset','veryfast',
     '-crf','16','-movflags','+faststart',file+'.mp4'],{cwd:out,windowsHide:true,stdio:['pipe','ignore','inherit']})
   await page.exposeFunction('frame',data=>new Promise((resolve,reject)=>
     encoder.stdin.write(Buffer.from(data,'base64'),error=>error?reject(error):resolve())))
 }
 await page.exposeFunction('still',(id,bytes)=>writeFile(file+'-'+id+'.jpg',Buffer.from(bytes,'base64')))
 await page.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {referenceStudy}=await import('/studio/profile-studies.js')
   const canvas=document.createElement('canvas')
   canvas.style.cssText='position:fixed;left:0;top:0;width:960px;height:720px'
   document.body.replaceChildren(canvas)
   const view=await createView(canvas)
   const data=referenceStudy('yun')
   data.parts.beard='ranger'
   await view.apply(data)
   await view.toggleFit()
   view.frame('neck',true)
   window.testView=view
 })
 await page.mouse.move(710,290)
 await page.mouse.down()
 const stats=await page.evaluate(async record=>{
   const {Vector3,Matrix4,MathUtils}=await import('/three/three.module.js')
   const view=window.testView
   const {root,face,head}=view.actor,spine=head.parent.parent
   const body=root.getObjectByName('MetaHuman • LOD0 • 体型素模')
   const {edge}=await (await fetch('/cache/fit.json')).json()
   const p=body.geometry.attributes.position,q=face.geometry.attributes.fitPosition
   let uniforms
   const compile=face.material.onBeforeCompile
   face.material.onBeforeCompile=function(shader,...args){
     compile.call(this,shader,...args);uniforms=shader.uniforms
   }
   face.material.needsUpdate=true
   const canvas=document.querySelector('canvas')
   const film=document.createElement('canvas')
   film.width=canvas.width;film.height=canvas.height
   const c=film.getContext('2d')
   const grad=c.createRadialGradient(470,310,30,480,335,620)
   grad.addColorStop(0,'#536674');grad.addColorStop(1,'#10181e')
   const a=new Vector3(),b=new Vector3(),m=new Matrix4(),rest=new Matrix4()
   const keys=new Map()
   for(let i=0;i<q.count;i++)if(q.getW(i)===1)keys.set(a.fromBufferAttribute(q,i).toArray().join(','),i)
   const seam=edge.map(([i])=>[i,keys.get(a.fromBufferAttribute(p,i).toArray().join(','))])
   if(seam.some(([,j])=>j===undefined))throw Error('Unattached neck edge')
   let gap=0,drift=0,min=Infinity,max=-Infinity,count=0
   for(let i=0;i<144;i+=record?1:3){
     const t=i/24
     const u=MathUtils.smoothstep(t,.75,3.55),v=MathUtils.smoothstep(t,3.55,6)
     canvas.onpointermove({clientX:710-215-208*u+335*v,clientY:290-36+85*u-39*v})
     view.draw(t)
     if(uniforms?.bodyFit?.value!==1)throw Error('No visible neck binding')
     m.multiplyMatrices(face.matrixWorld,uniforms.fromBody.value)
     for(const [j,k] of seam){
       a.fromBufferAttribute(p,j).applyMatrix4(body.matrixWorld)
       b.fromBufferAttribute(q,k).applyMatrix4(m)
       gap=Math.max(gap,a.distanceTo(b))
     }
     m.copy(spine.matrixWorld).invert().multiply(body.matrixWorld)
     if(!i)rest.copy(m)
     drift=Math.max(drift,...m.elements.map((n,j)=>Math.abs(n-rest.elements[j])))
     const x=a.set(0,0,0).applyMatrix4(face.matrixWorld).x
     min=Math.min(min,x);max=Math.max(max,x);count++
     if(record||i%36===0){
       c.fillStyle=grad;c.fillRect(0,0,film.width,film.height);c.drawImage(canvas,0,0)
       const bytes=film.toDataURL('image/jpeg',.96).split(',')[1]
       if(i%36===0)await window.still(i,bytes)
       if(record)await window.frame(bytes)
     }
   }
   return {count,edges:seam.length,gap,drift,travel:max-min}
 },record)
 await page.mouse.up()
 if(record){
   const done=once(encoder,'close')
   encoder.stdin.end()
   assert.equal((await done)[0],0)
 }
 console.log(stats)
 assert.equal(stats.edges,92)
 assert.ok(stats.gap<.0001&&stats.drift<.0001&&stats.travel>1)
 assert.deepEqual(errors,[])
}finally{
 if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end()
 await browser.close()
}
