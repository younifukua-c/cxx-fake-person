import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/PropCare'
await mkdir(dir,{recursive:true})
const prefix=process.argv.includes('--before')?'before':'wipe'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
 const frames=await page.evaluate(async()=>{
   const {newHousehold}=await import('/src/core/household.js')
   const {handling}=await import('/src/core/handling.js')
   const {picture}=await import('/src/render/illustration.js')
   const {actorRig}=await import('/src/render/actor-rig.js')
   const {Group,Vector3}=await import('/three/three.module.js')
   const canvas=document.createElement('canvas'),draw=await picture(canvas)
   const world=newHousehold(0,true),props=handling(world),dad=world.people.dad.person
   const rig=actorRig(new Group(),dad.profile.appearance.model)
   const list=[],sheet=document.createElement('canvas'),c=sheet.getContext('2d')
   sheet.width=1320;sheet.height=760
   const point=(node,x,y,z)=>rig.rifle.worldToLocal(node.localToWorld(new Vector3(x,y,z))).toArray().map(Math.round)
   const frame=(scale,y)=>draw({scale,x:836-dad.x*scale,y:470-(dad.y-y)*scale},dad.elapsed,world.all,world.events.facts,props)
   let close,standard
   for(let i=1;i<=240;i++){
     world.tick(1/30);props.tick(1/30);rig.update(dad,1/30)
     if(i%3===0||i===1)frame(4.55,70)
     if(![30,39,48,57,66,75,84,93,102,111,120,129].includes(i))continue
     const n=list.length
     const {hand,elbow,arm}=rig.limbs[0]
     list.push({i,task:dad.task,wrist:point(hand,0,0,0),palm:point(hand,0,-45,0),elbow:point(elbow,0,0,0),shoulder:point(arm,0,0,0),wipe:rig.rifle.userData.wipe?.x})
     c.drawImage(canvas,506,280,660,380,n%3*440,Math.floor(n/3)*190,440,190)
     if(i===57){
       close=canvas.toDataURL('image/jpeg',.95)
       frame(1.4,94)
       standard=canvas.toDataURL('image/jpeg',.95)
     }
   }
   return {list,close,standard,strip:sheet.toDataURL('image/jpeg',.95)}
 })
 for(const label of ['strip','close','standard'])await writeFile(dir+'/'+prefix+'-'+label+'.jpg',Buffer.from(frames[label].split(',')[1],'base64'))
 console.log(frames.list.filter((_,i)=>i%3===0))
 assert.deepEqual(errors,[])
 if(prefix==='wipe'){
   const at=frames.list.map(v=>v.wipe)
   assert.ok(Math.max(...at)-Math.min(...at)>64)
 }
}finally{await browser.close()}
