import * as T from '/three/three.module.js'
import {H,W} from './lens.js'
import {inspectionPerson} from '/studio/game-cast.js'
import {detailOrbit,sightLine} from './inspection-orbit.js'
import {inspectionGesture} from './inspection-gesture.js'
import {socialPose} from './social-pose.js'
import {inspectionSpace} from './inspection-space.js'
import {portraitPass} from './identity-photo.js'

export function inspectionStage(canvas){
  const c=canvas.getContext('2d')
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(28,W/H,2,8000)
  const lens=detailOrbit(camera,cast)
  scene.background=new T.Color(0x101b25)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  renderer.localClippingEnabled=true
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
  Object.assign(key.shadow.camera,{left:-366,right:366,top:366,bottom:-366,near:210,far:1650})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=1.2
  key.shadow.bias=-.00018
  key.shadow.radius=4
  renderer.shadowMap.type=T.PCFShadowMap
  const cache=new Map(),rooms=new Map(),rays=new T.Raycaster()
  let current=null,revision=0
  const amber=new URLSearchParams(location.search).get('figures')!=='olive'
  function prepareRoom(id,place){
    const keyId=place||id
    if(!rooms.has(keyId))rooms.set(keyId,inspectionSpace(id,place).catch(e=>{rooms.delete(keyId);throw e}))
    return rooms.get(keyId)
  }
  function loadActor(id){
    if(!cache.has(id))cache.set(id,inspectionPerson(id,amber).then(person=>({
      ...person,gestures:new Map()
    })).catch(e=>{cache.delete(id);throw e}))
    return cache.get(id)
  }
  const photo=portraitPass(renderer)
  async function portrait(p){
    const person=await loadActor(p.profile.appearance.model)
    if(current?.person!==person)person.pose(p,0,0,false,0,0)
    return photo(person.root,1066+(person.eyeOffset??0),369,-.18)
  }
  async function show(id,rear,place,observer={}){
    const ticket=++revision
    const [person,back]=await Promise.all([loadActor(id),prepareRoom(id,place)])
    if(ticket!==revision)return false
    if(current){
      current.gesture.reset()
      scene.remove(current.person.root,current.back.group)
    }
    const side=observer.hand==='right'?'right':'left'
    if(!person.gestures.has(side))person.gestures.set(side,inspectionGesture(person,side))
    const eyes=sightLine(observer,person.eyeOffset)
    current={id,person,gesture:person.gestures.get(side),back,eyes,porch:id==='gu'&&!place,first:true}
    scene.add(back.group,person.root)
    const cold=current.porch
    ambient.color.setHex(cold?0xc5def6:0xfff7ef)
    ambient.intensity=cold?.91:1.08
    key.color.setHex(cold?0xffce98:0xffdeb2)
    renderer.shadowMap.enabled=key.castShadow=id==='gu'||!!person.study
    key.position.set(cold?3.8:id==='dad'?-2:2,cold?1.54:1.4,cold?1.68:2.4)
      .setLength(940).add(key.target.position)
    key.intensity=cold?3.18:2.17
    fill.position.set(cold?-2.8:id==='dad'?2:-2,cold?2.1:.6,cold?3.9:1.2)
    fill.color.setHex(cold?0xcce7ff:0xa0cfff)
    fill.intensity=cold?1.13:.96
    rim.intensity=cold?3.65:2.5
    rim.position.x=id==='dad'?1.3:-1.3
    rim.color.setHex(current.porch||place==='gu-washroom'?0x8fcfff:0xffad53)
    lens.cut(false,person.eyeOffset??0,id==='gu',eyes.eye,back)
    if(id==='gu')lens.rotate(-51,0)
    lens.apply()
    back.align(camera)
    if(rear)lens.cut(true,person.eyeOffset??0,false)
    return true
  }
  function cast(u,v){
    if(!current)return
    rays.setFromCamera(new T.Vector2(2*u/W-1,1-2*v/H),camera)
    for(const {object,point,face} of rays.intersectObject(current.person.root,true)){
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
        const thumb=object.geometry?.attributes.thumb
        const grippingThumb=!!(object.userData.gripping&&thumb&&face&&
          (thumb.getX(face.a)+thumb.getX(face.b)+thumb.getX(face.c))>1.5)
        return {part:part||'body',point,bone,grippingThumb}
      }
    }
  }
  function paint(p,t,talking,removed,progress,display=p.profile?.appearance?.phoneDisplay,lit=false){
    const {person,back,eyes,gesture}=current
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
    person.pose(p,t,talking,removed,progress,Math.sin(yaw))
    gesture(p.phonePose??p.gesture,t,current.porch,eyes.delta,yaw,display)
    const beat=socialPose(p)
    if(beat){
      person.neck.rotation.x+=beat.nod+beat.lean*.45
      person.neck.rotation.y+=beat.yaw
    }
    back.update(t)
    if(current.first){
      renderer.render(scene,camera)
      current.first=false
    }
    renderer.render(scene,camera)
    c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
    c.drawImage(renderer.domElement,0,0,W,H)
    const vignette=c.createRadialGradient(W/2,H*.45,264,W/2,H*.45,1000)
    vignette.addColorStop(0,'rgba(9,8,8,0)');vignette.addColorStop(1,'rgba(0,4,7,.64)')
    c.fillStyle=vignette;c.fillRect(0,0,W,H)
  }
  const centre=new T.Vector3(),normal=new T.Vector3(),toward=new T.Vector3()
  function phoneView(){
    const prop=current?.gesture.presented()
    if(!prop)return null
    centre.setFromMatrixPosition(prop.matrixWorld)
    normal.set(0,0,1).transformDirection(prop.matrixWorld)
    const facing=toward.subVectors(camera.position,centre).normalize().dot(normal)
    centre.project(camera)
    const x=Math.abs(centre.x),y=Math.abs(centre.y)
    const {scale:zoom,pitch}=lens.frame()
    // At high magnification a fingertip can fill the frame and put the
    // centre of the glass just outside it. Count that as inspecting too.
    const margin=Math.max(0,zoom-1)*.16
    const yaw=Math.abs(Math.atan2(camera.position.x,camera.position.z))
    const distance=Math.max(yaw*.7,x,y)
    if(centre.z>1||centre.z< -1||x>1+margin||y>1+margin)return {focus:'away',distance}
    if(zoom>1.05)return {focus:'reading',distance}
    if(facing<.12&&yaw>1.15)return {focus:'away',distance}
    const reading=x<.16&&y<.2&&Math.abs(pitch)>.025
    return {focus:reading?'reading':'idle',distance}
  }
  function roomPoint(x,y){
    rays.setFromCamera(new T.Vector2(2*x/W-1,1-2*y/H),camera)
    return current.back.point(rays)
  }
  return {lens,show,paint,portrait,prepareRoom,roomPoint,phoneView,hit:(x,y)=>cast(x,y)?.part,
    grippingThumb:(x,y)=>cast(x,y)?.grippingThumb,
    get origin(){return current?.person.origin},cancel:()=>revision++}
}
