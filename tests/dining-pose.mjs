import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'

const dir=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/PropCare'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const prefix=process.argv.includes('--before')?'old':'new'
try{
 const p=await browser.newPage()
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
 const pics=await p.evaluate(async leaveOnly=>{
   const {newHousehold}=await import('/src/core/household.js')
   const {estate,advance,decision}=await import('/src/core/estate.js')
   const {syncPeople}=await import('/src/core/checkpoint.js')
   const {initLife,newMorning,advanceLife}=await import('/src/core/daily-life.js')
   const {handling}=await import('/src/core/handling.js')
   const {seats}=await import('/src/core/furniture.js')
   const {sit}=await import('/src/core/seat-actions.js')
   const {level,feet}=await import('/src/core/room.js')
   const {makeGait,advanceGait}=await import('/src/core/gait.js')
   const {picture}=await import('/src/render/illustration.js')
   const canvas=document.createElement('canvas'),draw=await picture(canvas)
   const w=newHousehold(0,true),props=handling(w),imgs={}
   const frame=(scale,x,y)=>draw({scale,x:836-x*scale,y:470-y*scale},w.all[0].elapsed,w.all,w.events.facts,props)
   function pose(person,seat,task){
     const place=seats[seat]
     w.people[person.id].relocate(level,'hall',place.at,place.face)
     Object.assign(person,{task,daily:true,absent:false,gesture:null,elapsed:0})
     sit(person,{seat,action:task})
     person.gait=makeGait(person,feet(person))
     w.people[person.id].tick(.01)
   }
   const snap=()=>canvas.toDataURL('image/jpeg',.95)
   for(const p of w.all)p.absent=true
   frame(1.48,720,407)
   imgs.room=snap()
   const names=['west','near','east','far']
   w.all.forEach((p,i)=>pose(p,'dining-'+names[i],'eat'))
   for(let i=0;!leaveOnly&&i<55;i++){
     for(const p of w.all)p.elapsed+=.1
     frame(3.2,818,285)
     if(i===16||i===43)imgs['all'+i]=snap()
   }
   const panel=document.createElement('canvas'),c=panel.getContext('2d')
   panel.width=1380;panel.height=780
   for(const p of w.all)p.absent=p!==w.player.person
   for(let i=0;!leaveOnly&&i<42;i++){
     w.player.person.elapsed+=.1
     frame(3.15,728,262)
     if(i%7===0)c.drawImage(canvas,606,275,460,390,i/7%3*460,Math.floor(i/21)*390,460,390)
   }
   if(!leaveOnly)imgs.meal=panel.toDataURL('image/jpeg',.95)
   // This second run uses the campaign clock and the normal dinner schedule,
   // including the route through the kitchen and the staggered departure.
   const world=newHousehold(0),s=estate(world),items=handling(world)
   initLife(s,world)
   decision(s,'refuse')
   syncPeople(s,world)
   s.day=2;s.minute=325
   newMorning(s,world)
   const dinner=s.life.plan.meals[2]
   const parents=world.all.slice(1,3)
   const at=[0,.4,.8,1.2,1.8,2.4,3,3.8,4.6,5.6,6.4,7.6]
   const tracks=parents.map(actor=>{
     const strip=document.createElement('canvas')
     strip.width=1440;strip.height=1120
     return {actor,strip,n:0}
   })
   while(s.minute<1350&&tracks.some(t=>t.n<at.length)){
     advance(s,.3);advanceLife(s,world,.2);world.tick(.2)
     if(!dinner.ready||s.minute<dinner.ready+52)continue
     for(const track of tracks){
       const {actor,n,strip}=track
       if(n===at.length)continue
       if(actor.rising&&!actor.seatContact)throw Error('lost seat contact')
       if(actor.rising&&dinner.ate.includes(actor.id))track.leave??=actor.elapsed
       if(!track.leave||actor.elapsed-track.leave+.001<at[n])continue
       const f={scale:1.25,x:836-783*1.25,y:470-334*1.25}
       draw(f,actor.elapsed,world.all,world.events.facts,items)
       strip.getContext('2d').drawImage(canvas,596,330,480,280,n%3*480,Math.floor(n/3)*280,480,280)
       track.n++
     }
   }
   for(const {actor,n,strip} of tracks){
     if(n!==at.length)throw Error('no complete departure for '+actor.id+' '+JSON.stringify(dinner))
     imgs['departure-'+actor.id]=strip.toDataURL('image/jpeg',.95)
   }
   return imgs
 },process.argv.includes('--departure'))
 for(const [name,data] of Object.entries(pics))await writeFile(dir+'/'+prefix+'-'+name+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
