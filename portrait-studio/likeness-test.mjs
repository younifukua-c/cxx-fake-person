import {strict as assert} from 'node:assert'
import {readFile,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {profileKeys,profileShots,referenceStudy} from './profile-studies.js'
import {validate} from './schema.js'

const out='E:/temp/Pineveil/Studio/face-pair/'
for(const key of ['TEMP','TMP','TMPDIR'])assert.match(process.env[key],/^E:[/\\]/i)
const browser=await chromium.launch({headless:true,channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:1340,height:830}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||m.text().includes('NaN'))errors.push(m.text().slice(0,360))})
 await page.goto('http://127.0.0.1:2051/?thumb')
 await page.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const canvas=document.createElement('canvas'),host=document.createElement('div')
   canvas.style.cssText='display:block;width:936px;height:604px'
   document.body.replaceChildren(host);host.append(canvas)
   const v=await createView(canvas)
   v.pause()
   window.silhouette=()=>{
     const {rest,position}=v.actor.face.geometry.attributes
     const bands={}
     for(let i=0;i<rest.count;i++){
       const x=Math.abs(position.getX(i)),y=Math.round(position.getY(i)/5)*5,z=position.getZ(i)
       if(y>60||y< -90||z<0)continue
       const row=bands[y]??={front:0,edge:0,quarter:0}
       if(x<9)row.front=Math.max(row.front,Math.round(z))
       row.edge=Math.max(row.edge,Math.round(x))
       row.quarter=Math.max(row.quarter,Math.round(.8*x+.6*z))
     }
     return bands
   }
   window.checkJaw=async record=>{
     // Check the actual triangles either side of the soft-tissue falloff.
     // A discontinuous mask can make a spike even if the average width is right.
     const mesh=v.actor.face.geometry,{position}=mesh.attributes
     await v.apply({...record,values:{...record.values,jawThroat:0}})
     const before=position.clone()
     await v.apply(record)
     const length=(p,i,j)=>Math.hypot(p.getX(i)-p.getX(j),p.getY(i)-p.getY(j),p.getZ(i)-p.getZ(j))
     let peak=0,n=0
     for(let k=0;k<mesh.index.count;k++){
       const i=mesh.index.getX(k),j=mesh.index.getX(k%3===2?k-2:k+1)
       if(before.getY(i)>-10||before.getY(i)<-80||before.getZ(i)<15)continue
       const d=length(before,i,j)
       if(d<.1)continue
       peak=Math.max(peak,length(position,i,j)/d)
       n++
     }
     return {n,peak}
   }
   window.take=async (record,shot)=>{
     await v.apply(record)
     v.light(shot.light)
     v.frame(shot.camera,true)
     v.draw()
     const c=document.createElement('canvas')
     c.width=canvas.width;c.height=canvas.height
     const ctx=c.getContext('2d')
     ctx.fillStyle=shot.light==='twilight'?'#041d20':'#43404a'
     ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(canvas,0,0)
     return c.toDataURL('image/jpeg',.97)
   }
 })
 for(const key of profileKeys){
   const current=referenceStudy(key)
   const json=JSON.stringify(current,null,2)+'\n'
   assert.deepEqual(validate(JSON.parse(json)),current)
   await writeFile(out+key+'.json',json)
   const previous=await readFile(out+key+'-v1.json','utf8').catch(e=>{if(e.code!=='ENOENT')throw e})
   const records=previous?[validate(JSON.parse(previous)),current]:[current]
   const frames=[]
   for(const record of records){
     frames.push(await page.evaluate(([record,shot])=>window.take(record,shot),[record,profileShots[key]]))
   }
   await writeFile(out+key+'-study.jpg',Buffer.from(frames.at(-1).split(',')[1],'base64'))
   await writeFile(out+key+'-contour.json',JSON.stringify(await page.evaluate(()=>window.silhouette())))
   const jaw=await page.evaluate(data=>window.checkJaw(data),current)
   console.log(key,'jaw edges',jaw)
   assert.ok(jaw.n>500&&jaw.peak<2,'Excessive local stretch at the jaw')
   if(previous){
     assert.notEqual(frames[0],frames[1])
     const pair=await page.evaluate(async frames=>{
       const c=document.createElement('canvas')
       c.width=1440;c.height=465
       const ctx=c.getContext('2d')
       for(const [i,url] of frames.entries()){
         const img=new Image()
         img.src=url;await img.decode()
         ctx.drawImage(img,720*i,0,720,465)
       }
       return c.toDataURL('image/jpeg',.96)
     },frames)
     await writeFile(out+key+'-compare.jpg',Buffer.from(pair.split(',')[1],'base64'))
   }
   console.log(key,frames.length,json.length)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
