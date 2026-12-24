import * as T from '/three/three.module.js'
import {portrait} from './model.js'
import {fitting} from './fitting.js'
import {appearance} from './identity.js'
import {lookDown} from '/src/render/inspection-posture.js'

export async function createView(canvas){
 const actor=await portrait(false,true)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,3,6000)
 const gl=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
 gl.setPixelRatio(Math.min(2,devicePixelRatio))
 gl.shadowMap.enabled=true
 gl.shadowMap.type=T.PCFShadowMap
 const key=new T.DirectionalLight(),ring=new T.DirectionalLight(),bounce=new T.DirectionalLight()
 const hemi=new T.HemisphereLight(0xf7f6f4,0xbda49e,1)
 scene.add(actor.root,hemi,key,ring,bounce,key.target)
 key.castShadow=true
 const shadow=key.shadow.camera
 Object.assign(shadow,{near:50,far:2200})
 key.shadow.mapSize.set(2048,2048)
 key.shadow.bias=-.0004
 key.shadow.normalBias=.42
 key.shadow.radius=3.5
 const fill=new T.DirectionalLight(0xfff1e2,0)
 scene.add(fill)
 const person={memory:{state:{seconds:0,patience:0}},effect:{fingers:5}}
 let yaw=-.30,pitch=0,span=351,time=5.2,live=true,removed=false,transition,zoom=0
 let prev=0,hideHair=false
 let fit,training=false,latest,targetPart
 const eyeMaterial=actor.head.children.find(c=>c.geometry?.attributes.optical).material
 const glance=eyeMaterial.uniforms.portraitGlance
 let bowed=false,nod=0
 const pivot=new T.Vector3(0,1090,12)
 function light(id){
    const values={
      studio:[0xffe7d4,2.94,0xc8ddfa,1.23,0xb1dfff,3.55,1.07,1],
      window:[0xffeee0,3.37,0xd2deef,.28,0xffe3c3,1.16,.42,-1.04],
      twilight:[0xffe7d5,3.65,0xd2deef,.05,0xcadfed,.21,.16,-1.77],
      softbox:[0xfff6f4,3.24,0xc9d8ff,.68,0xc8d9f4,1.16,.65,1.04],
      rain:[0xffbf79,3.7,0x91c9ff,1.22,0x6ebaff,5.2,.62,1.45],
      sun:[0xfff2dc,3.24,0xe1f3ff,1.32,0xffd9ab,3.1,1.4,-1],
      fire:[0xffa963,4.1,0xc7a095,.84,0xffbc77,3.7,.74,-1.5]
    }[id]
    key.color.setHex(values[0]);key.intensity=values[1]
    bounce.color.setHex(values[2]);bounce.intensity=values[3]
    ring.color.setHex(values[4]);ring.intensity=values[5]
    hemi.intensity=values[6]
    key.userData.dx=values[7]*580
    eyeMaterial.uniforms.windowSide.value=Math.sign(values[7])
    key.userData.portrait=['window','twilight','softbox'].includes(id)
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
   targetPart=name
   if(canvas.id==='portrait')for(const b of document.querySelectorAll(canvas.closest('dialog')?'#catalogViews button':'#views button'))b.classList.toggle('on',b.dataset.choice===(['palm','palmDetail','finger'].includes(name)?'hand':name))
   actor.pose(person,time,0,removed,0,0)
   fit?.pose()
   actor.root.updateMatrixWorld(true)
   const hand=training?fit.hand():actor.hand.localToWorld(new T.Vector3(0,-45,0))
   const ear=actor.head.localToWorld(new T.Vector3(-87,60,-30))
   const mouth=actor.head.localToWorld(new T.Vector3(0,9,91))
   const beard=actor.head.localToWorld(new T.Vector3(0,-7,84))
   const eyes=actor.head.localToWorld(new T.Vector3(0,85,75))
   const lashLine=actor.head.localToWorld(new T.Vector3(-35,82,78))
   const portrait=actor.head.localToWorld(new T.Vector3(0,46,79))
   const jewel=actor.head.localToWorld(new T.Vector3(name==='leftJewel'?85:-85,44,-23))
   const tip=actor.head.localToWorld(new T.Vector3(0,40,84))
   const library=canvas.closest('#sitter')
   const close={
    ...(library?{
      side:[-Math.PI/2,0,332,portrait.x,portrait.y-8,portrait.z-76],
      back:[Math.PI,0,397,portrait.x,portrait.y-19,portrait.z-76]
    }:{}),
    study:[-.18,0,438*(1+.00125*(latest?.values.head??0)),portrait.x,portrait.y-30,portrait.z],
    likeness:[.69,-.095,262*(1+.00125*(latest?.values.head??0)),portrait.x,portrait.y-4,portrait.z-40],
    browPortrait:[-.33,-.048,Math.max(92,102/camera.aspect),eyes.x+4,eyes.y-5,eyes.z-10],
    leftJewel:[1.13,.02,114,...jewel.toArray()],rightJewel:[-1.13,.02,114,...jewel.toArray()],
    frames:[-.15,0,184,...eyes.toArray()],noseDetail:[0,.04,104,...tip.toArray()],
    coatView:[-.39,.045,1005,0,837+zoom,6],pants:[-.27,.06,864,0,339+.3*(latest?.values.legs??0),18],
    hand:[-1.27,.04,211,...hand.toArray()],palm:[1.17,-.32,201,...hand.toArray()],
    palmDetail:[1.17,-.32,62,...(training?fit.closeup('center'):hand).toArray()],
    finger:[1.17,-.32,43,...(training?fit.closeup('tip'):hand).toArray()],
    feet:training?[-.35,.54,305,0,32,64]:[-.46,.19,372,0,61,43],ear:[-1.46,.02,133,...ear.toArray()],
    eyes:[0,0,111,...eyes.toArray()],mouth:[0,0,110,...mouth.toArray()],
    lashDetail:[-.38,.29,60,...lashLine.toArray()],
    beard:[-.06,0,124,...beard.toArray()],beardCard:[-.08,0,97,...beard.toArray()],
    portraitDetail:[-.04,0,187,...portrait.toArray()],
    shoulderFront:[0,.035,Math.max(585,805/camera.aspect),0,936+zoom,4],
    shoulderBack:[Math.PI,.035,Math.max(585,805/camera.aspect),0,936+zoom,4],
    shoulderHigh:[-1.1,.53,Math.max(916,820/camera.aspect),0,812+zoom,8],
    shoulderRear:[-2.53,.23,Math.max(485,622/camera.aspect),0,930+zoom,-30],
    axilla:[-.74,-.12,Math.max(460,524/camera.aspect),-90,876+zoom,21],
    arms:[-.18,0,Math.max(981,1060/camera.aspect),0,827+zoom,30],
    chest:[-.58,0,602,0,862+zoom,25],neck:[-.25,0,265,0,1036+zoom,20],
    neckSide:[1.255,-.216,265,0,1036+zoom,20],
    profile:[-Math.PI/2,0,325,0,1106+zoom,0],backProfile:[-1.95,0,736,0,846+zoom,0]
   }[name]
   const shift=zoom
   const angles={front:0,left:-.73,side:-Math.PI/2,back:Math.PI,right:.73,rear:2.65}
   const full=name==='full',face=name==='face'||name==='hair',torso=name==='torso'
   const target=close?close[0]:full||face||torso?(instant?yaw:-.22):angles[name]
   const angle=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))
   const from=[yaw,pitch,span,...pivot.toArray()]
   const to=[yaw+angle,0,full?1660:torso?870:name==='hair'?423:face?346:span,0,
     full?555+shift*.52:torso?856+shift*.85:1090+shift,full?0:12]
   if(close)to.splice(1,5,...close.slice(1))
   else if(!full&&!torso&&!face){to[3]=pivot.x;to[4]=pivot.y;to[5]=pivot.z}
   const start=performance.now(),lookFrom=glance.value
   transition=now=>{
     const a=instant?1:T.MathUtils.smoothstep(now-start,0,235)
     const state=from.map((n,i)=>T.MathUtils.lerp(n,to[i],a))
     ;[yaw,pitch,span]=state
     pivot.fromArray(state,3)
     // Shift the gaze only in the side-glance view. Never change the saved eye shape.
     glance.value=T.MathUtils.lerp(lookFrom,name==='browPortrait'?-4.3:name==='likeness'?1.45:0,a)
     if(a===1)transition=null
   }
   if(instant)transition(start)
 }
 function draw(sampleTime=time){
   actor.pose(person,sampleTime,0,removed,0,0)
   fit?.pose()
   if(nod>0&&!training){
     const ease=T.MathUtils.smoothstep
     lookDown(actor.neck,actor.glanceDown,.18,ease(nod,0,.32),ease(nod,.11,.9),
       ease(nod,.22,1),ease(nod,0,.85))
   }
   // Keep the light and shadow frustum together when looking below the chest.
   const y=T.MathUtils.clamp(pivot.y,150,1090)
   key.target.position.set(pivot.x,y,pivot.z)
   key.position.set(pivot.x+key.userData.dx,y+(key.userData.portrait?254:410),pivot.z+568)
   const radius=span>960?810:span>480?540:315
   if(shadow.right!==radius){
     Object.assign(shadow,{left:-radius,right:radius,top:radius,bottom:-radius})
     shadow.updateProjectionMatrix()
   }
   for(const child of actor.head.children)if(child.isLineSegments)child.layers.set(hideHair?1:0)
   aim()
   fill.position.copy(camera.position).sub(pivot)
   fill.intensity=.72-.49*T.MathUtils.smoothstep(pivot.y,700,915)
   gl.render(scene,camera)
 }
 function tick(now){
   const dt=Math.max(0,Math.min(.045,(now-prev)/1000))
   if(live)time+=dt
   nod=T.MathUtils.clamp(nod+(bowed?1:-1)*dt/.68,0,1)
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
   transition=targetPart=null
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
   e.preventDefault();transition=targetPart=null
   const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1)
   if(!e.ctrlKey&&!e.metaKey){
     pivot.y=T.MathUtils.clamp(pivot.y-T.MathUtils.clamp(span*.0017,.17,.9)*delta,15,1240+zoom)
     return
   }
   const r=canvas.getBoundingClientRect(),u=e.clientX-r.left-r.width/2,v=e.clientY-r.top-r.height/2
   const next=T.MathUtils.clamp(span*Math.exp(.0015*delta),training?32:60,1750)
   // Anchor on the selected surface, including toes, hands and garments.
   aim()
   const ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2(2*u/r.width,-2*v/r.height),camera)
   const targets=[]
   actor.root.traverseVisible(o=>{if(o.isMesh&&o.layers.test(camera.layers))targets.push(o)})
   const hit=ray.intersectObjects(targets,false)[0]
   if(hit&&next<span){
     pivot.copy(hit.point)
     pan(u*next/span,v*next/span)
   }else pan(u*(next/span-1),v*(next/span-1))
   span=next
 },{passive:false})
 const apply=async data=>{
   const p=data.values,offset=.60*p.legs+.38*p.torso+.13*p.neckY
   if(span<570&&pivot.y>800)pivot.y+=offset-zoom
   zoom=offset
   latest=data
   if(training)fit.apply(appearance(data),data.parts)
   await actor.apply(data)
   if(['hand','palm','palmDetail','finger'].includes(targetPart))frame(targetPart,true)
 }
 async function toggleFit(){
   fit??=await fitting(actor)
   training=!training
   if(training)fit.apply(appearance(latest),latest.parts)
   fit.visible(training)
   // Keep the camera for a like-for-like comparison, including a manual orbit.
   if(['hand','palm','palmDetail','finger','feet'].includes(targetPart)){
     frame(targetPart==='feet'?'feet':'hand',true)
   }
   return training
 }
 // The library borrows the live viewport, never the editor's document.
 // Restore the user's camera, clothing layer and training pose on cancel.
 function browse(){
   const state={yaw,pitch,span,targetPart,center:pivot.clone(),training,removed,hideHair,glance:glance.value,light:canvas.parentElement.dataset.light}
   drag=transition=targetPart=null
   if(training)fit.visible(false)
   training=removed=hideHair=false
   return accepted=>{
     transition=null
     light(state.light)
     if(accepted){frame('study',true);return}
     glance.value=state.glance
     ;({yaw,pitch,span,targetPart,training,removed,hideHair}=state)
     pivot.copy(state.center)
     if(training){fit.apply(appearance(latest),latest.parts);fit.visible(true)}
   }
 }
 return {apply,light,frame,draw,toggleFit,browse,resize,clearHair:on=>{hideHair=on},start:()=>gl.setAnimationLoop(tick),stop:()=>gl.setAnimationLoop(null),
    pause:()=>{
      live=!live
      actor.neck.userData.posePaused=!live
      // Take the garment envelope again at the exact frozen pose.
      if(!live)actor.hairFit.lining.geometry.attributes.position.needsUpdate=true
      return live
    },
    coat:()=>removed=!removed,bow:on=>{bowed=on},actor,camera,
    snapshot:()=>{draw();return canvas.toDataURL('image/webp',.91)}}
}
