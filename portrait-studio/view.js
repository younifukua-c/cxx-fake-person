import * as T from '/three/three.module.js'
import {portrait} from './model.js'

export async function createView(canvas){
 const actor=await portrait()
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,3,6000)
 const gl=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
 gl.setPixelRatio(Math.min(2,devicePixelRatio))
 gl.shadowMap.enabled=true
 gl.shadowMap.type=T.PCFSoftShadowMap
 const key=new T.DirectionalLight(),ring=new T.DirectionalLight(),bounce=new T.DirectionalLight()
 const hemi=new T.HemisphereLight(0xf7f6f4,0xbda49e,1)
 scene.add(actor.root,hemi,key,ring,bounce,key.target)
 key.castShadow=true
 Object.assign(key.shadow.camera,{left:-315,right:315,top:315,bottom:-315,near:100,far:1900})
 key.shadow.mapSize.set(2048,2048)
 key.shadow.bias=-.0004
 key.shadow.normalBias=.42
 key.target.position.y=1050
 const person={memory:{state:{seconds:0,patience:0}},effect:{fingers:5}}
 let yaw=-.30,pitch=0,span=351,time=5.2,live=true,removed=false,transition,zoom=0
 let prev=0
 const pivot=new T.Vector3(0,1090,12)
 function light(id){
    const values={
      studio:[0xffe3c9,3.16,0xbcdafa,1.02,0xb1dfff,4.1,1.09,1],
      rain:[0xffbf79,3.7,0x91c9ff,1.22,0x6ebaff,5.2,.62,1.45],
      sun:[0xfff2dc,3.24,0xe1f3ff,1.32,0xffd9ab,3.1,1.4,-1],
      fire:[0xffa963,4.1,0xc7a095,.84,0xffbc77,3.7,.74,-1.5]
    }[id]
    key.color.setHex(values[0]);key.intensity=values[1]
    bounce.color.setHex(values[2]);bounce.intensity=values[3]
    ring.color.setHex(values[4]);ring.intensity=values[5]
    hemi.intensity=values[6]
    key.position.set(values[7]*580,1460,568)
    ring.position.set(-values[7],1,-1.6)
    bounce.position.set(-values[7],.47,1.8)
    canvas.parentElement.dataset.light=id
 }
 light('studio')
 function aim(){
   const dist=Math.max(794,span*1.95)
   camera.position.setFromSphericalCoords(dist,Math.PI/2-pitch,yaw).add(pivot)
   camera.lookAt(pivot)
   camera.fov=2*Math.atan(span/(2*dist))*180/Math.PI
   camera.updateProjectionMatrix()
   camera.updateMatrixWorld()
 }
 function frame(name,instant=false){
   const shift=zoom
   const angles={front:0,left:-.73,side:-Math.PI/2,back:Math.PI,right:.73}
   const full=name==='full',face=name==='face',torso=name==='torso'
   const target=full||face||torso?yaw:angles[name]
   const angle=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))
   const from=[yaw,pitch,span,...pivot.toArray()]
   const to=[yaw+angle,0,full?1660:torso?870:face?346:span,0,
     full?555+shift*.52:torso?856+shift*.85:1090+shift,full?0:12]
   if(!full&&!torso&&!face){to[3]=pivot.x;to[4]=pivot.y;to[5]=pivot.z}
   const start=performance.now()
   transition=now=>{
     const a=instant?1:T.MathUtils.smoothstep(now-start,0,235)
     const state=from.map((n,i)=>T.MathUtils.lerp(n,to[i],a))
     ;[yaw,pitch,span]=state
     pivot.fromArray(state,3)
     if(a===1)transition=null
   }
   if(instant)transition(start)
 }
 function draw(){
   actor.pose(person,time,0,removed,0,0)
   aim()
   gl.render(scene,camera)
 }
 function tick(now){
   if(live)time+=Math.min(.045,(now-prev)/1000)
   prev=now
   transition?.(now)
   draw()
 }
 function resize(){
   const {clientWidth:w,clientHeight:h}=canvas
   camera.aspect=w/Math.max(1,h);gl.setSize(w,h,false)
 }
 new ResizeObserver(resize).observe(canvas)
 resize()
 let drag
 const right=new T.Vector3(),up=new T.Vector3()
 function pan(x,y){
   const u=span/canvas.clientHeight
   pivot.addScaledVector(right.setFromMatrixColumn(camera.matrixWorld,0),-x*u)
   pivot.addScaledVector(up.setFromMatrixColumn(camera.matrixWorld,1),y*u)
 }
 canvas.onpointerdown=e=>{
   transition=null
   canvas.setPointerCapture(e.pointerId)
   drag={x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey}
 }
 canvas.onpointermove=e=>{
   if(!drag)return
   const x=e.clientX-drag.x,y=e.clientY-drag.y
   if(drag.pan)pan(x,y)
   else{yaw-=x*.007;pitch=T.MathUtils.clamp(pitch+y*.006,-1.38,1.38)}
   drag.x=e.clientX;drag.y=e.clientY
 }
 canvas.onlostpointercapture=()=>{drag=null}
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.ondblclick=()=>frame('face')
 canvas.addEventListener('wheel',e=>{
   e.preventDefault();transition=null
   const r=canvas.getBoundingClientRect(),u=e.clientX-r.left-r.width/2,v=e.clientY-r.top-r.height/2
   const next=T.MathUtils.clamp(span*Math.exp(.0015*e.deltaY),60,1750)
   // Account for the depth of the chosen facial surface. At macro zoom,
   // even the difference between nose and iris would cause visible drift.
   aim()
   const ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2(2*u/r.width,-2*v/r.height),camera)
   const hit=ray.intersectObject(actor.face,false)[0]
   const depth=hit?-hit.point.applyMatrix4(camera.matrixWorldInverse).z-camera.position.distanceTo(pivot):0
   const width=s=>s*(1+depth/Math.max(794,s*1.95))
   const f=(width(next)-width(span))/span
   pan(u*f,v*f);span=next
 },{passive:false})
 const apply=async data=>{
   const p=data.values,offset=.60*p.legs+.38*p.torso+.13*p.neckY
   if(span<570)pivot.y+=offset-zoom
   zoom=offset
   await actor.apply(data)
 }
 return {apply,light,frame,draw,start:()=>gl.setAnimationLoop(tick),stop:()=>gl.setAnimationLoop(null),
    pause:()=>live=!live,coat:()=>removed=!removed,actor,
    snapshot:()=>{draw();return canvas.toDataURL('image/webp',.91)}}
}
