// Capture the final vertex positions in the same WebGL pass used by the
// studio, after all shape, gravity, pose and garment corrections.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {initial} from './schema.js'
import {hairs} from './hairstyles.js'
import {castKeys,study} from './portraits.js'

const out=process.env.INSPECTION_OUTPUT
for(const dir of [out,process.env.TMP,process.env.TEMP,process.env.TMPDIR])assert.match(dir,/^E:[/\\]/i)
const before=process.argv.includes('--before'),all=process.argv.includes('--all')
const label=before?'before':all?'all':'after'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({viewport:{width:760,height:720}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-400))})
 await p.goto('http://127.0.0.1:2051/?thumb')
 await p.evaluate(async()=>{
   const {createView}=await import('/studio/view.js')
   const {inspectionGesture}=await import('/src/render/inspection-gesture.js')
   const {Vector3,Ray}=await import('/three/three.module.js')
   const canvas=document.createElement('canvas')
   canvas.style.cssText='width:760px;height:720px'
   document.body.replaceChildren(canvas)
   const gl=canvas.getContext('webgl2',{antialias:true,alpha:true})
   const source=gl.shaderSource.bind(gl),link=gl.linkProgram.bind(gl)
   const tracked=new WeakSet(),programs=new WeakSet()
   gl.shaderSource=(shader,text)=>{
     if(text.includes('vec3 hangingStrand(')){
       const target=text.includes('vec3 m=(modelViewMatrix')?'vec3 m=(modelViewMatrix':'transformed=hangingStrand(position,along,trailing);'
       assertSource(text.includes(target))
       text=text.replace('void main()', 'out vec3 checkedPoint;\nvoid main()')
         .replace(target,target.startsWith('vec3 m')?'checkedPoint=p;'+target:target+'checkedPoint=transformed;')
       tracked.add(shader)
     }
     source(shader,text)
   }
   function assertSource(ok){if(!ok)throw Error('Unrecognized hair shader')}
   gl.linkProgram=program=>{
     if(gl.getAttachedShaders(program).some(s=>tracked.has(s))){
       gl.transformFeedbackVaryings(program,['checkedPoint'],gl.INTERLEAVED_ATTRIBS)
       programs.add(program)
     }
     link(program)
   }
   const buffer=gl.createBuffer(),draw=gl.drawArrays.bind(gl)
   let line,xyz
   for(const method of ['drawElements','drawArrays']){
     const call=gl[method].bind(gl)
     gl[method]=(...args)=>{
       if(line&&!xyz&&args[0]===gl.LINES&&programs.has(gl.getParameter(gl.CURRENT_PROGRAM))){
         const count=line.geometry.attributes.position.count
         xyz=new Float32Array(count*3)
         gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,buffer)
         gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,xyz.byteLength,gl.STREAM_READ)
         gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer)
         gl.enable(gl.RASTERIZER_DISCARD)
         gl.beginTransformFeedback(gl.POINTS)
         draw(gl.POINTS,0,count)
         gl.endTransformFeedback()
         gl.disable(gl.RASTERIZER_DISCARD)
         gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,xyz)
         gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null)
         if(gl.getError()!==gl.NO_ERROR||!xyz.some(v=>v>100))throw Error('No transformed positions')
       }
       call(...args)
     }
   }
   const view=await createView(canvas),{actor}=view
   const pose=actor.pose,gesture=inspectionGesture(actor)
   let phone=false
   actor.pose=(person,t,...rest)=>{pose(person,t,...rest);gesture(phone?'phone':null,t,false)}
   // Check segments, not just endpoints. The neutral mesh marks which
   // triangle belongs to each pinna even after asymmetric ear edits.
   function collisions(){
     const g=actor.face.geometry,{rest,position}=g.attributes,idx=g.index.array
     const cells=new Map(),hits=[0,0],sample=[]
     const point=i=>new Vector3().fromBufferAttribute(position,i)
     function ear(i){
       const x=Math.abs(rest.getX(i)),y=rest.getY(i),z=rest.getZ(i)
       return x>75&&y>21&&y<92&&z> -50&&z< -10
     }
     const bin=x=>Math.floor(x/4)
     for(let i=0;i<idx.length;i+=3){
       if(!ear(idx[i])&&!ear(idx[i+1])&&!ear(idx[i+2]))continue
       const a=point(idx[i]),b=point(idx[i+1]),c=point(idx[i+2])
       const tri={a,b,c,last:-1}
       for(let y=bin(Math.min(a.y,b.y,c.y));y<=bin(Math.max(a.y,b.y,c.y));y++)
         for(let z=bin(Math.min(a.z,b.z,c.z));z<=bin(Math.max(a.z,b.z,c.z));z++){
           const key=(a.x>0?50000:0)+y*256+z
           if(!cells.has(key))cells.set(key,[])
           cells.get(key).push(tri)
         }
     }
     const ray=new Ray(),a=ray.origin,b=new Vector3(),hit=new Vector3()
     const order=line.geometry.index?.array
     let tested=0
     for(let k=0;k<(order?.length??xyz.length/3);k+=2){
       const i=order?order[k]:k,j=order?order[k+1]:k+1
       a.fromArray(xyz,i*3);b.fromArray(xyz,j*3)
       if(!Number.isFinite(a.x+a.y+a.z+b.x+b.y+b.z))throw Error('Invalid segment')
       if(Math.min(a.y,b.y)>155||Math.max(a.y,b.y)< -10||Math.min(a.z,b.z)>25||
          Math.max(a.z,b.z)< -90||Math.max(Math.abs(a.x),Math.abs(b.x))<42)continue
       const len=ray.direction.subVectors(b,a).length()
       if(!len)continue
       ray.direction.divideScalar(len)
       const side=+(a.x>0)
       tested++
       segment:for(let y=bin(Math.min(a.y,b.y));y<=bin(Math.max(a.y,b.y));y++)
         for(let z=bin(Math.min(a.z,b.z));z<=bin(Math.max(a.z,b.z));z++){
           const set=cells.get(side*50000+y*256+z)
           if(!set)continue
           for(const tri of set){
             if(tri.last===k)continue
             tri.last=k
             if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit)&&hit.distanceTo(a)<=len){
               hits[side]++
               if(sample.length<4)sample.push([a,b,hit].map(q=>q.toArray().map(Math.round)))
               break segment
             }
           }
         }
     }
     return {hits,tested,sample}
   }
   window.check=async(doc,cam,time)=>{
     if(doc){gesture.reset();await view.apply(doc)}
     phone=time>0
     if(cam)view.frame(cam,true)
     xyz=null
     line=actor.head.children.find(o=>o.isLineSegments&&o.visible)
     if(!line)throw Error('Missing groom')
     view.draw(time)
     if(!xyz)throw Error('Hair not drawn')
     const u=line.material.uniforms
     const delay=u?.tipLag?.value.distanceTo(u.midLag.value)
     return {...collisions(),delay,pitch:actor.neck.rotation.x,image:cam?canvas.toDataURL('image/jpeg',.952).split(',')[1]:null}
   }
 },null)
 const styles=['Hair_L_MessyClumps','Hair_L_Straight','Hair_S_LowPonytail','Hair_M_SideSweptFringe','Hair_S_BobLayered','Hair_M_BobMessy','Hair_S_BrushCut','game']
 const poses=[{}, {earSize:82,earFlare:91,earTip:96,earY:70,earBias:90,earZ:72,earRim:85,lobe:60,side:-62,curl:70},
   {earSize:-75,earFlare:-64,earY:-85,earBias:-95,earTilt:-75,earZ:-75,sideburn:85,volume:-58,width:70}]
 const results=[]
 for(const hair of all?Object.keys(hairs).filter(k=>k!=='none'):styles){
   for(const [pose,values] of poses.entries()){
     const doc=initial()
     Object.assign(doc.parts,{hair,ear_left:'bead',ear_right:'bead',gender:'female'})
     Object.assign(doc.values,values)
     const motion=pose===1&&styles.includes(hair)
     for(const time of motion?[0,.22,.6,.93,1.34,1.85]:[0]){
       const cam=styles.includes(hair)&&!pose?'ear':motion&&time===.93?'leftJewel':null
       const {image,...record}=await p.evaluate(args=>window.check(...args),[time?null:doc,cam,time])
       results.push({hair,pose,time,...record})
       if(image)await writeFile(out+'/'+label+'-'+hair+'-'+cam+'.jpg',Buffer.from(image,'base64'))
     }
   }
   console.log(hair,results.filter(r=>r.hair===hair).map(r=>r.hits.join('/')).join(' '))
 }
 if(all){
   // Include the actual three head blends, then sample short time steps
   // where the hair is still settling. A long seek resets inertia.
   for(const id of castKeys){
     const doc=study(id)
     for(const time of [0,.08,.16,.24,.32,.40,.48,.56,.64,.72,.8,.88,.96]){
       const cam=time===0?'ear':time===.96?'leftJewel':null
       const {image,...record}=await p.evaluate(args=>window.check(...args),[time?null:doc,cam,time])
       results.push({hair:doc.parts.hair,pose:id,time,...record})
       if(image)await writeFile(out+'/'+label+'-'+id+'-'+cam+'.jpg',Buffer.from(image,'base64'))
     }
     console.log(id,results.filter(r=>r.pose===id).map(r=>r.hits.join('/')).join(' '))
   }
 }
 await writeFile(out+'/'+label+'.json',JSON.stringify(results))
 assert.deepEqual(errors,[])
 assert.ok(results.some(r=>r.pitch>.24))
 assert.ok(results.every(r=>r.tested>0))
 if(all&&!before)assert.ok(results.some(r=>r.delay>.001),'no differential hair response')
 const failed=results.filter(r=>r.hits.some(Boolean))
 if(!before)assert.equal(failed.length,0,JSON.stringify(failed.slice(0,2)))
 console.log(label,results.length,'frames,',failed.length,'with intersections')
}finally{await browser.close()}
