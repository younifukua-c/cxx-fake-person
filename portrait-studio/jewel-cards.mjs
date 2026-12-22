// Isolated WebGL renders of the exact meshes used by the fitting room.
import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
import {pieces,jewelrySets} from './ornaments.js'
const dir=new URL('./wear/',import.meta.url)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({viewport:{width:512,height:512}})
 const errors=[]
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-1100))})
 await p.goto('http://127.0.0.1:2051/?thumb')
 await p.evaluate(async()=>{
   const T=await import('/three/three.module.js')
   const {buildPiece}=await import('/studio/accessories.js')
   const {palette}=await import('/studio/jewelry.js')
   const {accessoriesFor,noAccessories}=await import('/studio/ornaments.js')
   const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,1000)
   const gl=new T.WebGLRenderer({antialias:true,alpha:true})
   gl.setSize(490,400)
   const key=new T.DirectionalLight(0xffeacf,3.7),rim=new T.DirectionalLight(0xc6e6ff,4)
   key.position.set(-.8,1.3,2);rim.position.set(1,.7,-.3)
   scene.add(new T.HemisphereLight(0xfffaff,0x999999,1.4),key,rim)
   const out=document.createElement('canvas')
   out.width=245;out.height=200
   const ctx=out.getContext('2d')
   window.card=(kind,id)=>{
     const M=palette(kind==='suite'?accessoriesFor(id):noAccessories)
     const item=new T.Group()
     scene.add(item)
     const piece=(type,name,x,y,s)=>{
       const g=new T.Group()
       buildPiece(g,type,name,M)
       item.add(g)
       g.position.set(x,y,0);g.scale.setScalar(s)
       g.rotation.y=type==='specs'?-.089:-.37
       g.rotation.x=type==='specs'?.14:.21
     }
     if(kind==='suite'){
       const a=accessoriesFor(id)
       piece('specs',a.specs,0,28,1)
       for(const x of [-32,32])piece('ear',a.ear_left,x,-14,1.74)
     }else piece(kind,id,0,0,1)
     const box=new T.Box3().setFromObject(item,true)
     const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
     item.position.sub(center)
     const h=Math.max(size.x/1.225,size.y)*.61
     Object.assign(cam,{left:-h*1.225,right:h*1.225,top:h,bottom:-h})
     cam.position.z=460;cam.updateProjectionMatrix()
     gl.render(scene,cam)
     ctx.clearRect(0,0,245,200);ctx.drawImage(gl.domElement,0,0,245,200)
     item.traverse(o=>o.geometry?.dispose())
     Object.values(M).forEach(m=>m.dispose());scene.remove(item)
     return out.toDataURL('image/webp',.95).split(',')[1]
   }
 })
 for(const [kind,list] of Object.entries({...pieces,suite:jewelrySets})){
   for(const id of Object.keys(list)){
     const src=await p.evaluate(([k,v])=>window.card(k,v),[kind,id])
     if(errors.length)throw Error(errors[0])
     await writeFile(new URL('gem'+kind+id+'.webp',dir),Buffer.from(src,'base64'))
   }
   console.log(kind,Object.keys(list).length)
 }
}finally{await browser.close()}
