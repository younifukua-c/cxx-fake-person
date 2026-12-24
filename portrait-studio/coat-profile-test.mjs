// Same camera and light for each cut. The narrow, high shoulders and
// deep rib cage exercise the shoulder/torso boundaries at their extremes.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {closet} from './clothes.js'
import {initial} from './schema.js'
const root=process.env.INSPECTION_OUTPUT
for(const dir of [root,process.env.TEMP,process.env.TMP,process.env.TMPDIR])assert.match(dir,/^E:[/\\]/i)
const label=process.argv.includes('--before')?'before':'after'
const full=process.argv.includes('--all')
await mkdir(root,{recursive:true})
const browser=await chromium.launch({headless:true,channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:720,height:840}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-480))})
 await p.goto('http://127.0.0.1:2051/?thumb')
 await p.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const T=await import('/three/three.module.js')
   const {inspectionGesture}=await import('/src/render/inspection-gesture.js')
   const canvas=document.createElement('canvas')
   document.body.replaceChildren(canvas)
   canvas.style.cssText='width:720px;height:840px'
   const view=await createView(canvas)
   view.resize()
   const {actor}=view,pose=actor.pose,gesture=inspectionGesture(actor)
   let phone=false
   const upper=actor.limbs.map(({arm})=>arm.children.find(o=>o.userData.part==='coat').children[0].children[0])
   const cuffs=actor.limbs.map(({elbow})=>elbow.children.find(o=>o.userData.part==='coat').children.find(o=>o.geometry?.attributes.tailoring))
   const aPoint=new T.Vector3(),bPoint=new T.Vector3()
   let seamError=0,samples=0
   function checkElbows(){
     actor.root.updateMatrixWorld(true)
     for(let i=0;i<upper.length;i++){
       const a=upper[i].geometry.attributes.position,b=cuffs[i].geometry.attributes.position
       for(let j=0;j<32;j++){
         aPoint.fromBufferAttribute(a,j).applyMatrix4(upper[i].matrixWorld)
         bPoint.fromBufferAttribute(b,b.count-32+j).applyMatrix4(cuffs[i].matrixWorld)
         seamError=Math.max(seamError,aPoint.distanceTo(bPoint))
       }
     }
     samples++
   }
   window.elbows=()=>({seamError,samples})
   actor.pose=(person,t,...args)=>{pose(person,t,...args);gesture(phone?'phone':null,t,false)}
   const board=document.createElement('canvas'),ctx=board.getContext('2d')
   let cols,w,h
   window.setup=(columns,rows,width,height)=>{
     cols=columns;w=width;h=height;board.width=w*columns;board.height=h*rows
     const sky=ctx.createLinearGradient(0,0,board.width,board.height)
     sky.addColorStop(0,'#39474f');sky.addColorStop(1,'#17212a')
     ctx.fillStyle=sky;ctx.fillRect(0,0,board.width,board.height)
     ctx.imageSmoothingQuality='high'
   }
   window.photo=async(doc,angle,i,title,action)=>{
     phone=false;gesture.reset()
     await view.apply(doc)
     view.frame('torso',true);view.frame(angle,true)
     view.draw(0)
     if(action){
       phone=true
       const ticks=action===true?48:action
       for(let j=1;j<ticks;j++){
         actor.pose({memory:{state:{seconds:0,patience:0}},effect:{fingers:5}},j/24,0,false,0,0)
         checkElbows()
       }
       view.draw(ticks/24)
     }
     checkElbows()
     const x=i%cols*w,y=Math.floor(i/cols)*h
     ctx.drawImage(canvas,x,y,w,h)
     ctx.fillStyle='#eee1c8';ctx.font='15px sans-serif'
     ctx.fillText(title,x+14,y+23)
     const {position:a}=actor.coat.geometry.attributes
     const rows=[]
     for(let k=0;k<a.count;k+=32){
       const xs=[],ys=[],zs=[]
       for(let j=k;j<k+32;j++){
         xs.push(a.getX(j));ys.push(a.getY(j));zs.push(a.getZ(j))
       }
       rows.push([ys[0],Math.max(...zs),Math.min(...zs),Math.max(...xs),ys[8]].map(Math.round))
     }
     if(!rows.flat().every(Number.isFinite))throw Error('bad coat geometry')
     const inverse=new T.Matrix4().copy(actor.coat.matrixWorld).invert()
     // Check the actual pant seams, flaps and snaps at their own angle and
     // height against the closed shell. No depth test or camera dependency.
     const point=new T.Vector3(),matrix=new T.Matrix4()
     let clearance=Infinity
     for(const {thigh} of actor.limbs)for(const part of thigh.children){
       if(!part.isMesh)continue
       matrix.multiplyMatrices(inverse,part.matrixWorld)
       const v=part.geometry.attributes.position
       for(let i=0;i<v.count;i++){
         point.fromBufferAttribute(v,i).applyMatrix4(matrix)
         if(point.y<rows[0][0]-12||point.y>80)continue
         const ray=new T.Vector3(point.x,0,point.z)
         const axis=ray.clone().normalize(),cross=new T.Vector3(axis.z,0,-axis.x)
         let last
         for(let r=0;r<rows.length&&rows[r][0]<150;r++){
           const base=r*32,pa=new T.Vector3(),pb=new T.Vector3()
           let at
           for(let k=0;k<32;k++){
             pa.fromBufferAttribute(a,base+k)
             pb.fromBufferAttribute(a,base+(k+1)%32)
             const left=pa.dot(cross),right=pb.dot(cross)
             if(left<=0&&right>0){
               at=pa.lerp(pb,-left/(right-left))
               break
             }
           }
           if(!at)throw Error('Bad shell ring '+r)
           if(point.y<at.y){
             if(last){
               const wall=last.lerp(at,(point.y-last.y)/(at.y-last.y))
               clearance=Math.min(clearance,wall.dot(axis)-ray.length())
             }
             break
           }
           last=at
         }
       }
     }
     return {rows,clearance}
   }
   window.save=()=>board.toDataURL('image/jpeg',.95).split(',')[1]
 })
 const results=[]
 const file=name=>root+'/'+label+'-'+name
 const save=async name=>writeFile(file(name)+'.jpg',Buffer.from(await p.evaluate(()=>window.save()),'base64'))
 const setup=(...args)=>p.evaluate(args=>window.setup(...args),args)
 const wear=async(jacket,angle,i,title,shape=0,action=false)=>{
   const d=initial()
   Object.assign(d.parts,{jacket,hair:'Hair_S_Messy',beard:'clean',gender:shape===1?'male':'female'})
   Object.assign(d.values,[{years:21,body:-13,shoulders:-100,slope:-100,chest:85,arm:-100,bust:-42,bustY:-39,bustSpan:-24},
     {years:45},{years:36,adiposity:82,armWidth:35,belly:26,hip:21},{years:28}][shape])
   const sample=await p.evaluate(args=>window.photo(...args),[d,angle,i,title,action])
   results.push({jacket,angle,shape,action,...sample})
 }
 await setup(2,1,600,700)
 await wear('racer','side',0,'')
 await wear('racer','left',1,'')
 await save('racer')
 console.log('Profile sections',results[0].rows.length)
 const variants=Object.entries(closet.jacket)
 for(const angle of full?['side','front','back']:['side']){
   await setup(6,3,246,287)
   for(const [i,[key,[name]]] of variants.entries())await wear(key,angle,i,name)
   await save(angle)
   console.log(angle,variants.length)
 }
 if(full){
   await setup(4,2,344,401)
   for(let i=0;i<8;i++){
     const key=['racer','alpine','city','ranger'][i%4]
     await wear(key,i<4?'neckSide':'shoulderRear',i,closet.jacket[key][0],2)
   }
   await save('shoulder')
   for(const pose of ['fit','phone']){
     await setup(4,3,324,378)
     for(let i=0;i<12;i++){
       const key=['racer','alpine','city','ranger'][i%4]
       await wear(key,pose==='fit'?'side':'left',i,closet.jacket[key][0],1+Math.floor(i/4),pose==='phone')
     }
     await save(pose)
   }
   await setup(5,2,320,373)
   for(const [row,key] of ['racer','city'].entries()){
     for(const [i,tick] of [8,17,30,43,70].entries()){
       await wear(key,'right',row*5+i,closet.jacket[key][0],row?3:0,tick)
     }
   }
   await save('bend')
 }
 await writeFile(file('profile')+'.json',JSON.stringify(results))
 assert.deepEqual(errors,[])
 console.log('Min trouser clearance',Math.min(...results.map(v=>v.clearance)))
 console.log('Clips',results.filter(v=>v.clearance<0).map(v=>v.jacket+' / '+v.shape+' '+v.clearance.toFixed(2)))
 const elbows=await p.evaluate(()=>window.elbows())
 console.log('Elbows',elbows)
 if(label==='after'){
   assert.ok(elbows.seamError<.001,'Sleeve separated at the elbow')
   for(const {jacket,shape,rows,clearance} of results){
     assert.ok(clearance>0&&Number.isFinite(clearance),jacket+' trouser overlap at shape '+shape)
     const chest=rows.filter(([y])=>y>=160&&y<=300)
     assert.ok(chest.length>=10,jacket+' lacks chest sections')
   }
 }
 console.log('Rendered',results.length,'outfit views')
}finally{await browser.close()}
