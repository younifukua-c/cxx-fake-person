import * as T from '/three/three.module.js'
import {releaseEstate} from './estate-present.js'
import {H,W} from './lens.js'
import {residentModel} from './resident-model.js'
import {detailOrbit,sightLine} from './inspection-orbit.js'
import {inspectionGesture} from './inspection-gesture.js'
import {inspectionPresentation} from './inspection-presentation.js'
import {socialPose} from './social-pose.js'
import {focusBackdrop} from './inspection-focus.js'
import {inspectionHandoff} from './inspection-handoff.js'
import {inspectionPockets} from './inspection-pockets.js'
import {detailCache} from './estate-detail.js'
import {portraitPass} from './identity-photo.js'
import {detailLens,mountDetail,obstructed,solveInRigSpace} from './eye-detail.js'
import {nearbyDetails} from './eye-detail-nearby.js'

export function inspectionStage(canvas,field){
  const c=canvas.getContext('2d')
  const scene=new T.Scene(),camera=field?.camera??new T.PerspectiveCamera(28,W/H,2,8000)
  const lens=field?detailLens(field):detailOrbit(camera,cast)
  const backdrop=field?null:focusBackdrop()
  let renderer,pockets,photo
  function prepareSurface(){
    if(renderer)return
    renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
    renderer.localClippingEnabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    pockets=inspectionPockets(renderer)
    photo=portraitPass(renderer)
  }
  if(!field)prepareSurface()
  const scans=detailCache()
  const ambient=new T.HemisphereLight(0xfff7ef,0x946858,1.12)
  const key=new T.DirectionalLight(0xffdeb2,2.34),fill=new T.DirectionalLight(0xa0cfff,.96)
  const rim=new T.DirectionalLight(0xffbd74,2.8)
  key.position.set(2,1.4,2.4)
  fill.position.set(-2,.6,1.2)
  rim.position.set(-1,1,-1.55)
  // Keep the light in the scene at zero intensity when off to avoid
  // recompiling skin and hair shaders at every switch.
  const cameraLamp=new T.DirectionalLight(0xfff2d9,0)
  scene.add(ambient,key,fill,rim,cameraLamp,cameraLamp.target)
  key.target.position.set(0,1042,0)
  scene.add(key.target)
  Object.assign(key.shadow.camera,{left:-750,right:750,top:750,bottom:-750,near:75,far:1890})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=1.2
  key.shadow.bias=-.00018
  // The portrait key is a broad source. Leave some light in the shadow
  // of the jaw across both the neck and the cloth immediately beneath it.
  key.shadow.intensity=.68
  key.shadow.radius=5
  const cache=new Map(),rays=new T.Raycaster()
  let current=null,revision=0
  const amber=new URLSearchParams(location.search).get('figures')!=='olive'
  function release(){
    scans.release()
    if(!current)return
    current.gesture.reset()
    current.person.handoff.reset()
    current.person.motion.reset()
    current.detail?.dispose()
    scene.remove(current.person.root)
    current=null
  }
  function loadActor(id){
    if(!cache.has(id))cache.set(id,residentModel(id,amber,!!field).then(person=>{
      return {...person,gestures:new Map(),handoff:inspectionHandoff(person)}
    }).catch(e=>{cache.delete(id);throw e}))
    return cache.get(id)
  }
  const nearby=field&&nearbyDetails(field,loadActor)
  async function portrait(p){
    const person=await loadActor(p.profile.appearance.model)
    prepareSurface()
    if(current?.person!==person){
      person.pose(p,0,0,false,0,0)
      person.complexion(0,1)
    }
    return photo(person.root,1066+(person.eyeOffset??0),369,-.18)
  }
  async function show(id,rear,place,observer={}){
    const ticket=++revision
    const person=await loadActor(id)
    if(ticket!==revision)return false
    release()
    nearby?.release(id)
    const side=observer.hand??'left'
    if(!person.gestures.has(side))person.gestures.set(side,inspectionGesture(person,side))
    const eyes=sightLine(observer,person.eyeOffset)
    const porch=observer.outdoor??(id==='gu'&&!place)
    current={id,person,gesture:person.gestures.get(side),eyes,porch,first:true}
    if(field){
      current.detail=mountDetail(field,person,observer.subject)
      lens.track(observer.bearing)
      return true
    }
    scene.add(person.root)
    current.study=inspectionPresentation(person,lens)
    ambient.color.setHex(porch?0xd5e5f7:0xfaf1e4)
    ambient.intensity=1.05
    key.color.setHex(porch?0xffe7ce:0xffe4c7)
    renderer.shadowMap.enabled=key.castShadow=true
    key.intensity=2.36
    fill.color.setHex(porch?0xc6deff:0xd1e2ff)
    fill.intensity=.94
    rim.intensity=2.55
    rim.color.setHex(porch?0xafd9ff:0xffddac)
    lens.track(observer.bearing)
    lens.cut(rear,person.eyeOffset??0,id==='gu',eyes.eye)
    lens.apply()
    return true
  }
  function cast(u,v){
    if(!current||field&&!current.detail.root.visible)return
    const nearest=field?.hit(u,v)
    if(field){
      rays.params.Line.threshold=.08
      rays.near=camera.near
      rays.far=camera.far
    }
    rays.setFromCamera(new T.Vector2(2*u/W-1,1-2*v/H),camera)
    const direct=nearest&&nearest.id===current.detail.id&&!nearest.object.material?.clippingPlanes?.length
    const hits=direct?[nearest]:rays.intersectObject(current.person.root,true)
    for(const {object,point,face,uv,distance} of hits){
      if(nearest&&obstructed(current.detail,nearest,distance))return
      if(object.material?.clippingPlanes?.some(plane=>plane.distanceToPoint(point)<0))continue
      let visible=true,part,bone
      for(let node=object;node;node=node.parent){
        if(!node.visible){visible=false;break}
        if(!part&&node.userData.part){
          part=node.userData.part
          if(['leg','shoe','hand','phone'].includes(part))bone=node
        }
      }
      if(visible){
        if(object.userData.beltHit?.(uv)&&object.worldToLocal(point.clone()).z>0)part='strap'
        // A continuous trouser mesh belongs to the thigh. Below the bend
        // it is the shin that carries the clicked patch through a stride.
        if(part==='leg'&&bone?.userData.cuff){
          const shin=current.person.rig.limbs.find(limb=>limb.thigh===bone)?.shin
          if(shin&&shin.worldToLocal(point.clone()).y<0)bone=shin
        }
        const thumb=object.geometry?.attributes.thumb
        const grippingThumb=!!(object.userData.gripping&&thumb&&face&&
          (thumb.getX(face.a)+thumb.getX(face.b)+thumb.getX(face.c))>1.5)
        const anchor=part==='face'?current.person.rig.head:bone??object
        const region=part==='hand'?current.study?.identify(object):undefined
        return {part:part||'body',point,bone,grippingThumb,anchor,region}
      }
    }
  }
  function pose(p,t,talking,removed,progress,display,props,exchange,yaw){
    const {person,eyes,gesture}=current
    person.handoff.reset()
    person.pose(p,t,talking,removed,progress,Math.sin(yaw))
    person.complexion(p.rainExposure??(current.porch?1:0),-1,p)
    const solve=()=>person.motion(p,t,props,removed,progress,exchange)
    const active=field?solveInRigSpace(person.root,solve):solve()
    gesture(p.phonePose??p.gesture,t,current.porch,eyes.delta,active&&!p.phonePose?0:yaw,display)
    const beat=!active&&socialPose(p)
    if(beat){
      person.neck.rotation.x+=beat.nod+beat.lean*.45
      person.neck.rotation.y+=beat.yaw
    }
    person.finishHands?.(p)
    person.handoff.pose(exchange)
    current.study?.pose()
    if(exchange||['lifting','lowering','open'].includes(current.study?.status))person.finishWrist?.()
    person.coat?.userData.fitTrim?.()
    person.shirt?.userData.fitTrim?.()
  }
  function paint(p,t,talking,removed,progress,display=p.profile?.appearance?.phoneDisplay,lit=false,props,exchange){
    const {person,detail:mount}=current
    if(mount){
      mount.pose(()=>pose(p,t,talking,removed,progress,display,props,exchange,lens.frame().yaw))
      // In the estate the body shares the walking camera's render pass.
      // Keep only the square held-object view on this auxiliary canvas.
      const view=exchange?.view
      let item
      if(view?.canvas.isConnected){
        prepareSurface()
        const width=Math.min(canvas.height,Math.max(800,Math.ceil(canvas.width*.26)))
        if(renderer.domElement.width!==width)renderer.setSize(width,width,false)
        item=pockets(view,t,width)
      }
      const panels=removed&&person.shirt?.visible&&person.shirt.userData.panels
      const eligible=canvas.width>=6000&&renderer?.capabilities.maxTextureSize>=8192
      if(eligible&&item)scans.update(item.name,8192,item.materials,performance.now())
      else if(eligible&&panels?.length)scans.update('plaid',8192,panels,performance.now())
      else scans.update(null,0,[],performance.now())
      return
    }
    if(renderer.domElement.width!==canvas.width||renderer.domElement.height!==canvas.height){
      renderer.setSize(canvas.width,canvas.height,false)
    }
    lens.apply()
    cameraLamp.intensity=lit?2.15:0
    if(lit){
      cameraLamp.position.copy(camera.position)
      camera.getWorldDirection(cameraLamp.target.position).multiplyScalar(850).add(camera.position)
    }
    const yaw=Math.atan2(camera.position.x,camera.position.z)
    // Keep the softbox and edge light on the viewer's side of the action.
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    const shadow=key.shadow.camera
    const detail=T.MathUtils.smoothstep(lens.frame().scale,.42,1.13)
    shadow.zoom=1+detail
    shadow.updateProjectionMatrix()
    camera.getWorldDirection(key.target.position).multiplyScalar(Math.hypot(camera.position.x,camera.position.z))
    key.target.position.set(0,T.MathUtils.lerp(612,T.MathUtils.clamp(camera.position.y+key.target.position.y,173,1028),detail),0)
    key.position.set(-2.5*cs+2.7*sn,2.15,2.7*cs+2.5*sn).setLength(940).add(key.target.position)
    fill.position.set(2.7*cs+sn,.8,cs-2.7*sn)
    rim.position.set(1.45*cs-2*sn,1.1,-2*cs-1.45*sn)
    pose(p,t,talking,removed,progress,display,props,exchange,yaw)
    lens.followPose(person.rig.pelvis)
    lens.exchangeFocus(person.rig.spine,exchange)
    if(current.first){
      renderer.render(scene,camera)
      current.first=false
    }
    renderer.render(scene,camera)
    c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
    releaseEstate(canvas)
    backdrop(c,camera,current.porch,person.rig.limbs)
    c.drawImage(renderer.domElement,0,0,W,H)
    const item=pockets(exchange?.view,t)
    // Stream a single set. While dressed the centre ray can move from
    // the woven shell to the leather belt. A held item takes precedence.
    const eligible=canvas.width>=6000&&renderer.capabilities.maxTextureSize>=8192
    const panels=person.shirt?.visible&&person.shirt.userData.panels
    const shell=person.coat?.userData.panels
    if(eligible&&item)scans.update(item.name,8192,item.materials,performance.now())
    else if(eligible&&shell?.length&&!removed)scans.draw(renderer,scene,camera,lens.frame().scale,performance.now())
    else if(eligible&&panels?.length)scans.update('plaid',8192,panels,performance.now())
    else scans.update(null,0,[],performance.now())
    const vignette=c.createRadialGradient(W/2,H*.45,264,W/2,H*.45,1000)
    vignette.addColorStop(0,'rgba(9,8,8,0)');vignette.addColorStop(1,'rgba(0,4,7,.64)')
    c.fillStyle=vignette;c.fillRect(0,0,W,H)
  }
  const centre=new T.Vector3(),normal=new T.Vector3(),toward=new T.Vector3()
  function phoneView(){
    const prop=current?.gesture.presented()
    if(!prop||field&&!current.detail.root.visible)return null
    centre.setFromMatrixPosition(prop.matrixWorld)
    normal.set(0,0,1).transformDirection(prop.matrixWorld)
    const facing=toward.subVectors(camera.position,centre).normalize().dot(normal)
    centre.project(camera)
    const x=Math.abs(centre.x),y=Math.abs(centre.y)
    const {scale:zoom,pitch}=lens.frame()
    // At high magnification a fingertip can fill the frame and put the
    // centre of the glass just outside it. Count that as inspecting too.
    const margin=Math.max(0,zoom-1)*.16
    const yaw=Math.abs(field?lens.frame().yaw:Math.atan2(camera.position.x,camera.position.z))
    const distance=Math.max(yaw*.7,x,y)
    if(centre.z>1||centre.z< -1||x>1+margin||y>1+margin)return {focus:'away',distance}
    if(field&&facing<.12)return {focus:'away',distance}
    if(zoom>1.05)return {focus:'reading',distance}
    if(facing<.12&&yaw>1.15)return {focus:'away',distance}
    const reading=x<.16&&y<.2&&Math.abs(pitch)>.025
    return {focus:reading?'reading':'idle',distance}
  }
  return {lens,show,paint,portrait,prepareSubject:loadActor,phoneView,hit:(x,y)=>cast(x,y)?.part,
    get study(){return current?.study},
    hasPack:()=>current?.person.handoff.hasPack(),
    grippingThumb:(x,y)=>cast(x,y)?.grippingThumb,
    get origin(){return current?.person.origin},cancel(){revision++;release()}}
}
