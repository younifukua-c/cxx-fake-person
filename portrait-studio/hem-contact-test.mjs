import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'

assert.match(process.env.TEMP??'',/^E:[/\\]/i)
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
 const page=await browser.newPage()
 await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
 const result=await page.evaluate(async()=>{
   const T=await import('/three/three.module.js')
   const {inspectionPerson}=await import('/studio/game-cast.js')
   const {study}=await import('/studio/portraits.js')
   const {closet}=await import('/studio/clothes.js')
   const {portrait}=await import('/studio/model.js')
   const game=await inspectionPerson('mom',true)
   if(game.study!=='mom')throw Error('Missing fitted model')
   const person={memory:{state:{seconds:0,patience:0}},effect:{fingers:5}}
   const inv=new T.Matrix4(),mat=new T.Matrix4(),pt=new T.Vector3(),normal=new T.Vector3()
   // Reproduce the vertex shader's quilt relief and the flex of every finger.
   function vertices(mesh,cut,flex,visit){
     const {position,tendon}=mesh.geometry.attributes
     mat.multiplyMatrices(inv,mesh.matrixWorld)
     for(let i=0;i<position.count;i++){
       pt.fromBufferAttribute(position,i)
       if(tendon)pt.x+=flex*tendon.getX(i)
       else if(['alpine','forest','polar'].includes(cut)){
         const line=pt.y+2.8*Math.sin(Math.atan2(pt.x,pt.z)*Math.hypot(pt.x,pt.z)*.037)
         const amount=cut==='alpine'?4.7*(1-Math.cos(line*6.283/46)):2.2
         pt.addScaledVector(normal.fromBufferAttribute(mesh.geometry.attributes.normal,i),amount)
       }
       visit(pt.applyMatrix4(mat))
     }
   }
   // Independent ray/triangle check in the YZ plane. Use the actual side at
   // each sample's depth, not the silhouette used by the fitter.
   function garment(mesh,cut){
     const verts=[],rows=new Map(),idx=mesh.geometry.index
     vertices(mesh,cut,0,p=>verts.push(p.clone()))
     const at=i=>verts[idx?idx.getX(i):i]
     for(let i=0;i<(idx?.count??verts.length);i+=3){
       const a=at(i),b=at(i+1),c=at(i+2)
       const u=b.clone().sub(a),v=c.clone().sub(a)
       const det=u.y*v.z-u.z*v.y
       if(Math.abs(det)<1e-6)continue
       const tri={a,u,v,det,lo:Math.min(a.z,b.z,c.z),hi:Math.max(a.z,b.z,c.z)}
       for(let j=Math.floor(Math.min(a.y,b.y,c.y)/10);j<=Math.floor(Math.max(a.y,b.y,c.y)/10);j++){
         if(!rows.has(j))rows.set(j,[])
         rows.get(j).push(tri)
       }
     }
     return (p,side)=>{
       let gap=Infinity
       for(const t of rows.get(Math.floor(p.y/10))??[]){
         if(p.z<t.lo||p.z>t.hi)continue
         const y=p.y-t.a.y,z=p.z-t.a.z
         const b=(y*t.v.z-z*t.v.y)/t.det,c=(t.u.y*z-t.u.z*y)/t.det
         if(b>=0&&c>=0&&b+c<=1)gap=Math.min(gap,side*(p.x-t.a.x-b*t.u.x-c*t.v.x))
       }
       return gap
     }
   }
   const report=[]
   async function run(data,label,removed=false,actor=game){
     const spine=actor.limbs[0].arm.parent
     await actor.apply(data)
     const jacket=data.parts.jacket
     const torso=removed?spine.children.find(o=>o.userData.part==='shirt'):actor.coat
     const result={label,hand:Infinity,sleeve:Infinity,frames:0}
     let sides=0
     const cut=removed?'lining':jacket
     let gap
     for(let frame=0;frame<32;frame++){
       actor.pose(person,frame*.41,frame%2,removed,0,0)
       actor.root.updateMatrixWorld(true)
       inv.copy(spine.matrixWorld).invert()
       gap??=garment(torso,cut)
       for(const {hand,elbow,sign,fingers} of actor.limbs){
         if(hand.userData.fabricGrip)continue
         const skin=hand.children.find(o=>o.visible&&o.geometry?.attributes.tendon)
         const flex=sign*fingers[1].rotation.z+.236
         vertices(skin,cut,flex,p=>{
           const clearance=gap(p,sign)
           if(Number.isFinite(clearance))sides|=sign===1?1:2
           result.hand=Math.min(result.hand,clearance)
         })
         elbow.traverseVisible(o=>{
           if(!o.geometry?.attributes.tailoring&&!o.userData.ringSize)return
           vertices(o,cut,0,p=>{result.sleeve=Math.min(result.sleeve,gap(p,sign))})
         })
       }
       result.frames++
     }
     if(!removed&&sides!==3)throw Error('Missing hand coverage '+label)
     result.hem=Math.round(new T.Box3().setFromBufferAttribute(torso.geometry.attributes.position).min.y)
     report.push(result)
   }
   const base=study('mom')
   await run(base,'mom')
   for(const jacket of Object.keys(closet.jacket)){
     if(jacket===base.parts.jacket)continue
     await run({...base,parts:{...base.parts,jacket}},jacket)
   }
   await run(base,'restore')
   await run({...base,values:{...base.values,hip:80,waist:65,hands:70,adiposity:75}},'full')
   for(const key of ['dad','gu']){
     const data=study(key)
     await run(data,key)
     await run(data,key+'-lining',true)
   }
   const studio=await portrait(false,true)
   await run(base,'studio',false,studio)
   await run({...base,parts:{...base.parts,jacket:'city'},values:{...base.values,
     shoulders:-65,arm:55,forearm:65,hands:80,curlHand:75,hip:70}},'studio-long',false,studio)
   await run({...base,values:{...base.values,arm:-70,waist:80,hip:65,forearm:70,flanks:65}},'studio-short',false,studio)
   return report
 })
 console.table(result.map(r=>({...r,hand:r.hand.toFixed(2),sleeve:r.sleeve.toFixed(2)})))
 assert.equal(result[0].hem,result.find(r=>r.label==='restore').hem)
 assert.ok(result[0].hem<result.find(r=>r.label==='ranger').hem-75)
 for(const r of result)assert.ok(r.hand>0&&r.sleeve>0&&Number.isFinite(r.hand+r.sleeve),r.label)
}finally{await browser.close()}
