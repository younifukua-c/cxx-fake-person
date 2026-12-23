import * as T from '/three/three.module.js'
import {clamp,H,W} from './lens.js'

const full=.37,limit=4.6
const standing=new T.Vector3(0,603,0)
const wideAt=z=>1-T.MathUtils.smoothstep(z,full,.68)

// Express the keeper's height in the subject's rig units. A different
// outfit or the player's zoom must never change the relative eye line.
export function sightLine({height,subjectHeight}={},offset=0){
  const subject=1109+offset
  const eye=height>0&&subjectHeight>0 ? subject*height/subjectHeight : subject
  return {eye,delta:eye-subject}
}

// A real point on the garment holds the cursor. Rotate around the bone
// inside it, so the back of the leg stays in frame as the front disappears.
export function detailOrbit(camera,cast){
  let yaw,pitch,zoom,dx,dy,tween
  const pivot=new T.Vector3()
  const face=new T.Vector3(0,1042,0)
  const plane=new T.Plane(),ray=new T.Raycaster()
  let includeArms=false,standingEye=1109,space
  function cut(rear=false,offset,roomForArms=includeArms,eye=standingEye,room=space){
    standingEye=eye
    space=room
    includeArms=roomForArms
    if(offset!=null)face.y=1042+offset
    yaw=rear===true?Math.PI:.055;pitch=0;zoom=1;dx=dy=0;tween=null
    pivot.copy(face)
    if(roomForArms){
      pivot.y-=66
      zoom=.8
    }
  }
  cut()
  function place(){
    const {smoothstep,lerp}=T.MathUtils
    const wide=wideAt(zoom),span=(492+wide*51)/zoom
    const reach=smoothstep(zoom,1,2.4)
    const radius=1390+wide*520-reach*540
    // Rotating never lifts the observer. Only inspecting a low point at
    // close range brings the viewer down into a crouch.
    const crouch=smoothstep(zoom,.52,1.15)*(1-smoothstep(pivot.y,530,880))
    const eye=lerp(standingEye,clamp(pivot.y+125,200,standingEye),crouch)
    camera.position.set(pivot.x+Math.sin(yaw)*radius,eye,pivot.z+Math.cos(yaw)*radius)
    space?.constrain(camera.position)
    const distance=camera.position.distanceTo(pivot)
    camera.lookAt(pivot)
    camera.rotateX(pitch)
    camera.fov=2*Math.atan(span/(2*distance))*180/Math.PI
    camera.setViewOffset(W,H,-dx,-dy,W,H)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function apply(){
    tween?.()
    place()
  }
  function animate(end){
    const start=performance.now(),from=[yaw,pitch,zoom,dx,dy,...pivot.toArray()]
    tween=()=>{
      const k=T.MathUtils.smoothstep(performance.now()-start,0,270)
      const next=from.map((v,i)=>T.MathUtils.lerp(v,end[i],k))
      ;[yaw,pitch,zoom,dx,dy]=next
      pivot.fromArray(next,5)
      if(k>=1)tween=null
    }
  }
  function measure(x,y){
    place()
    const hit=cast(x,y)
    if(!hit){
      ray.setFromCamera(new T.Vector2(2*x/W-1,1-2*y/H),camera)
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new T.Vector3()),pivot)
      const point=ray.ray.intersectPlane(plane,new T.Vector3())||pivot.clone()
      return {point,axis:new T.Vector3(pivot.x,clamp(point.y,-20,1230),pivot.z)}
    }
    const {point,bone,part}=hit
    const axis=point.clone()
    if(bone){
      bone.worldToLocal(axis)
      axis.x=0;axis.z=part==='shoe'?30:0
      if(bone.userData.cuff)axis.z=-32*T.MathUtils.smoothstep(-axis.y,268,543)
      bone.localToWorld(axis)
    }else{
      axis.x=0;axis.z=0
    }
    return {point,axis}
  }
  function dolly(factor,u,v){
    tween=null
    const next=clamp(zoom*factor,full,limit)
    if(next===zoom)return
    if(next===full){
      pivot.copy(standing);zoom=full;dx=dy=pitch=0
      return
    }
    const {point,axis}=measure(u,v)
    pitch=0
    // Blend only on the way back to the establishing shot. Zooming in
    // from the boots must never pull focus up to the chest.
    const fit=next<zoom?clamp((wideAt(next)-wideAt(zoom))/Math.max(.000001,1-wideAt(zoom)),0,1):0
    pivot.copy(axis).lerp(standing,fit)
    zoom=next;dx=dy=0
    place()
    point.project(camera)
    dx=(u-(point.x+1)*W/2)*(1-fit)
    dy=(v-(1-point.y)*H/2)*(1-fit)
  }
  function focus(x,y,part){
    const {axis}=measure(x,y)
    const next=Math.min(limit,Math.max(part==='hand'?2.1:1.42,zoom*1.53))
    animate([yaw,0,next,0,0,...axis.toArray()])
  }
  function pan(x,y){
    tween=null
    place()
    // Move the orbit axis with the image, including at oblique angles.
    const units=2*camera.position.distanceTo(pivot)*Math.tan(camera.fov*Math.PI/360)/H
    const right=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0)
    const up=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1)
    pivot.addScaledVector(right,-x*units).addScaledVector(up,y*units)
    pivot.clamp(new T.Vector3(-400,-110,-400),new T.Vector3(400,1330,400))
  }
  function rotate(x,y){
    tween=null
    yaw+=x*.005
    pitch=clamp(pitch+y*.00063/zoom,-.96,.48)
  }
  function turn(id){
    const a=({left:-1,right:1}[id]||0)*Math.PI/6
    const b=({up:1,down:-1}[id]||0)*Math.PI/10
    animate([yaw+a,clamp(pitch+b,-.96,.48),zoom,dx,dy,...pivot.toArray()])
  }
  return {cut,apply,zoom:dolly,rotate,pan,focus,turn,point:(u,v)=>[u,v],
    frame:()=>({shot:'orbit',scale:zoom,x:dx,y:dy,yaw,pitch,standingEye,eye:camera.position.y})}
}
