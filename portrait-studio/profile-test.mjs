import {strict as assert} from 'node:assert'
import {chromium} from 'playwright-core'
import {writeFile,mkdir} from 'node:fs/promises'
import {profileKeys,referenceStudy} from './profile-studies.js'
import {contourControls} from './face-fields.js'
import {validate,ids} from './schema.js'

const origin='http://127.0.0.1:2051'
const dir='E:/temp/Pineveil/Studio/face-pair/'
for(const key of ['TEMP','TMP','TMPDIR'])assert.match(process.env[key],/^E:[/\\]/i)
await mkdir(dir,{recursive:true})
const fields=contourControls.map(([key])=>key)
assert.equal(new Set(ids).size,ids.length)
for(const key of profileKeys){
 const sample=referenceStudy(key)
 assert.deepEqual(validate(JSON.parse(JSON.stringify(sample))),sample)
 const legacy=structuredClone(sample)
 for(const field of fields)delete legacy.values[field]
 const mapped=validate(legacy)
 for(const field of fields)assert.equal(mapped.values[field],0)
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1480,height:912}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(!r.ok()&&r.status()>=400)errors.push(r.url())})
 page.on('console',m=>{if(m.type()==='error'||m.text().includes('NaN'))errors.push(m.text().slice(0,300))})
 await page.goto(origin+'/?thumb')
 await page.exposeFunction('capture',async (name,data)=>{
   assert.match(name,/^[a-z-]+$/)
   await writeFile(dir+name+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 })
 const spans=await page.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {profileKeys,referenceStudy}=await import('/studio/profile-studies.js')
   const canvas=document.createElement('canvas')
   canvas.style.cssText='width:800px;height:800px;display:block'
   const host=document.createElement('div')
   document.body.replaceChildren(host);host.append(canvas)
   const view=await createView(canvas)
   view.pause();view.light('window')
   const board=(w,h)=>{
     const c=document.createElement('canvas')
     c.width=w;c.height=h
     const ctx=c.getContext('2d')
     const light=ctx.createLinearGradient(0,0,w,h)
     light.addColorStop(0,'#072327');light.addColorStop(1,'#143d41')
     ctx.fillStyle=light;ctx.fillRect(0,0,w,h)
     return ctx
   }
   const save=(id,ctx)=>window.capture(id,ctx.canvas.toDataURL('image/jpeg',.96))
   const plate=board(3*448,2*448),eyes=board(800,2*332),body=board(4*350,694)
   const skull=board(3*362,2*362),opening=board(4*360,2*195),torso=board(3*354,2*370)
   const limits=board(3*340,2*340),spans=[]
   const {actor}=view
   const {position,rest}=actor.face.geometry.attributes
   const {position:roots,color:browColor}=actor.root.getObjectByName('studio-brows').geometry.attributes
   const depth=()=>{
     let z=0
     for(let i=0;i<position.count;i++)
       if(Math.abs(position.getX(i))<18&&Math.abs(position.getY(i)-105)<20)z=Math.min(z,position.getZ(i))
     return Math.round(-z*10)/10
   }
   // Follow the same two strips of the real lid on every shape.
   const rim=upper=>{
     let sum=0,n=0
     for(let i=0;i<rest.count;i++){
       if(Math.abs(Math.abs(rest.getX(i))-34)>4||rest.getZ(i)<71)continue
       if(Math.abs(rest.getY(i)-(upper?85:77))>1.15)continue
       sum+=position.getY(i);n++
     }
     return sum/n
   }
   const {eyeSizes,lookValues,lashLooks}=await import('/studio/features.js')
   const lashSheet=board(3*420,2*246)
   const lashMesh=actor.face.getObjectByName('studio-lashes')
   for(const [row,key] of profileKeys.entries()){
     const data=referenceStudy(key)
     await view.apply(data)
     // Density leaves unused strands at the origin with zero opacity.
     const browSides=new Set()
     for(let i=0;i<roots.count;i+=5){
       if(browColor.getW(i)===0)continue
       const y=roots.getY(i)
       if(!(y>77&&y<117))throw Error(key+' brow outside ridge at '+y)
       browSides.add(Math.sign(roots.getX(i)))
     }
     if(!browSides.has(-1)||!browSides.has(1))throw Error(key+' missing brow')
     for(const [col,id] of ['front','right','profile'].entries()){
       view.frame('face',true);view.frame(id,true);view.draw()
       plate.drawImage(canvas,448*col,row*448,448,448)
       if(id==='right'){
         view.frame('likeness',true);view.draw()
         const ctx=board(800,800)
         ctx.drawImage(canvas,0,0);await save(key,ctx)
       }
     }
     view.frame('eyes',true);view.draw()
     eyes.drawImage(canvas,0,235,800,332,0,row*332,800,332)
     for(const [col,id] of ['front','side'].entries()){
       view.frame('full',true);view.frame(id,true);view.draw()
       body.drawImage(canvas,200,0,400,800,(row*2+col)*350,0,350,694)
     }
     for(const [col,id] of ['front','left','back'].entries()){
       view.frame('torso',true);view.frame(id,true);view.draw()
       torso.drawImage(canvas,180,55,440,460,col*354,row*370,354,370)
     }
     const bald={...data,parts:{...data.parts,hair:'none'}}
     const skullDepth=[],lidGap=[]
     for(const [col,occiput] of [-100,0,100].entries()){
       await view.apply({...bald,values:{...data.values,occiput}})
       skullDepth.push(depth())
       view.frame('profile',true);view.draw()
       limits.drawImage(canvas,0,0,800,800,col*340,row*340,340,340)
     }
     await view.apply(bald)
     for(const [col,id] of ['profile','rear','back'].entries()){
       view.frame(id,true);view.draw()
       skull.drawImage(canvas,0,0,800,800,col*362,row*362,362,362)
     }
     for(const [col,size] of ['自然','大眼','明眸'].entries()){
       await view.apply({...data,values:{...data.values,...lookValues(eyeSizes,eyeSizes[size])}})
       lidGap.push(Math.round(10*(rim(true)-rim(false)))/10)
       view.frame('eyes',true);view.draw()
       opening.drawImage(canvas,0,210,800,433,col*360,row*195,360,195)
     }
     view.draw(1.508)
     if(actor.face.morphTargetInfluences[0]<.99)throw Error('Missed blink')
     spans.push({key,skullDepth,lidGap})
     opening.drawImage(canvas,0,210,800,433,3*360,row*195,360,195)
     if(key==='leon'){
       const cuts=['细疏短绒','细密平直','浓黑短硬','疏长微垂','自然绒毛','浓密卷翘']
       const counts=[]
       for(const [i,style] of cuts.entries()){
         const values={...data.values,...lookValues(eyeSizes,eyeSizes['大眼']),...lookValues(lashLooks,lashLooks[style])}
         await view.apply({...data,values})
         view.frame('lashDetail',true);view.draw()
         const {attributes,drawRange}=lashMesh.geometry
         counts.push(drawRange.count/24)
         const root=attributes.position.getY(0)
         const x=i%3*420,y=Math.floor(i/3)*246
         lashSheet.drawImage(canvas,75,223,650,330,x,y,420,213)
         lashSheet.fillStyle='#d9ebe9';lashSheet.font='16px sans-serif'
         lashSheet.fillText(style,x+16,y+236)
         view.draw(1.508)
         if(Math.abs(attributes.position.getY(0)-root)<.5)throw Error('Lashes did not follow the lid')
         if(!attributes.position.array.every(Number.isFinite))throw Error('Nonfinite lash')
       }
       if(counts[0]>=counts[4]||counts[4]>=counts[1])throw Error('Unexpected lash density')
       await save('lashes',lashSheet)
     }
   }
   await save('skull',skull);await save('opening',opening);await save('torso',torso)
   await save('limits',limits)
   await save('faces',plate);await save('eyes',eyes);await save('body',body)
   return spans
 })
 console.log(spans)
 for(const {skullDepth:[a,b,c],lidGap:[x,y,z]} of spans){
   assert.ok(a>94&&b>a+10&&c>b+10)
   assert.ok(y>x+2&&z>y+.5)
 }
 assert.deepEqual(errors,[])
 console.log('PASS two documents and studio turnarounds')
}finally{await browser.close()}
