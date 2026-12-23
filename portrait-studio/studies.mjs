// Compare the same camera and pose across the real-time character studies.
import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
const dir='E:/temp/Pineveil/Studio/'
const p=await browser.newPage({viewport:{width:1200,height:800}})
p.on('pageerror',e=>console.error(e))
try{
 await p.goto('http://127.0.0.1:2051/?thumb')
 await p.evaluate(async()=>{
   const {createView}=await import('/studio/view.js'),{study}=await import('/studio/portraits.js')
   document.body.innerHTML='<canvas style="width:512px;height:592px"></canvas>'
   const canvas=document.querySelector('canvas'),view=await createView(canvas)
   window.sheet=async(options)=>{
     const result=document.createElement('canvas'),ctx=result.getContext('2d')
     const W=options?286:468,H=options?315:530
     const keys=['dad','mom','gu']
     result.width=W*(options?4:3);result.height=H*(options?3:2)
     for(let i=0;i<keys.length;i++){
       const data=study(keys[i])
       for(let j=0;j<(options?4:2);j++){
         if(options)data.parts.hair='Hair_'+options[i][j]
         await view.apply(data)
         view.frame('study',true)
         if(!options&&j)view.frame('left',true)
         view.draw()
         const x=W*(options?j:i),y=H*(options?i:j)
         const bg=ctx.createRadialGradient(x+W/2,y+H*.34,0,x+W/2,y+H*.45,H*.78)
         bg.addColorStop(0,'#515e63');bg.addColorStop(1,'#121921')
         ctx.fillStyle=bg;ctx.fillRect(x,y,W,H)
         ctx.drawImage(canvas,x,y,W,H)
         ctx.fillStyle='#fff3d0';ctx.font='16px Microsoft Yahei'
         ctx.fillText(options?options[i][j]:data.name,x+15,y+H-16)
       }
     }
     return result.toDataURL('image/jpeg',.95).split(',')[1]
   }
   window.sources=async()=>{
     const result=document.createElement('canvas'),ctx=result.getContext('2d')
     result.width=1200;result.height=380
     for(const [i,key] of ['dad','mom','gu'].entries()){
       const img=new Image()
       img.src='/art/'+key+'.webp'
       await img.decode()
       ctx.drawImage(img,img.width/2-img.height*.4,0,img.height*.8,img.height*.76,i*400,0,400,380)
     }
     return result.toDataURL('image/jpeg',.94).split(',')[1]
   }
 })
 const survey=process.argv.includes('--survey')
 if(survey){
   await writeFile(dir+'reference-cast.jpg',Buffer.from(await p.evaluate(()=>window.sources()),'base64'))
   const options=[['S_Casual','S_SweptUp','S_Messy','S_Clean'],['S_LowPonytail','S_PulledBack','S_UpdoBraids','M_BobSlick'],['M_Layered','S_Messy','M_BobMessy','M_SideSweptFringe']]
   await writeFile(dir+'survey-cast.jpg',Buffer.from(await p.evaluate(v=>window.sheet(v),options),'base64'))
 }
 await writeFile(dir+'studio-cast.jpg',Buffer.from(await p.evaluate(()=>window.sheet(null)),'base64'))
}finally{await browser.close()}
