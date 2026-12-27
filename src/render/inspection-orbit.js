import * as T from '/three/three.module.js'
import {clamp,H,W} from './lens.js'

const full=.37,limit=32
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
  let includeArms=false,standingEye=1109,bearing,follow,region
  const last=new T.Vector3(),local=new T.Vector3(),nextPoint=new T.Vector3()
  const fullTarget=standing.clone()
  let closeGrip=false
  function track(next){
    bearing=next
    if(!next)return
    yaw=next.min<=-Math.PI&&next.max>=Math.PI?Math.atan2(Math.sin(yaw),Math.cos(yaw)):clamp(yaw,next.min,next.max)
  }
  function cut(rear=false,offset,roomForArms=includeArms,eye=standingEye){
    standingEye=eye
    follow=null
    region='full'
    fullTarget.copy(standing)
    includeArms=roomForArms
    if(offset!=null)face.y=1042+offset
    yaw=rear===true?Math.PI:.055;pitch=0;zoom=1;dx=dy=0;tween=null
    pivot.copy(face)
    if(bearing){
      yaw=0
      zoom=full
      pivot.copy(standing)
    }else if(roomForArms){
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
    const azimuth=(bearing?.yaw??0)+yaw
    // A pan changes framing only. Sliding over to an arm cannot move
    // the viewer through the gate or around the back of a chair.
    camera.position.set((bearing?0:pivot.x)+Math.sin(azimuth)*radius,eye,
      (bearing?0:pivot.z)+Math.cos(azimuth)*radius)
    const distance=camera.position.distanceTo(pivot)
    camera.lookAt(pivot)
    camera.rotateX(pitch)
    camera.fov=2*Math.atan(span/(2*distance))*180/Math.PI
    camera.setViewOffset(W,H,-dx,-dy,W,H)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function apply(){
    closeGrip=false
    tween?.()
    track(bearing)
    place()
  }
  // Optical framing only. Do not move the observer, overwrite the user's
  // orbit or make a wrist target depend on zoom.
  const aim=new T.Vector3(),before=camera.quaternion.clone()
  function exchangeFocus(spine,exchange){
    if(!exchange||exchange.part!=='pack'&&!exchange.remove)return
    const {progress,side,still,focus=1}=exchange
    if(still)return
    const amount=T.MathUtils.smoothstep(progress,.29,.68)*T.MathUtils.smoothstep(focus,0,1)
    if(!amount)return
    closeGrip=true
    spine.localToWorld(aim.set(side*63,149,238))
    before.copy(camera.quaternion)
    camera.lookAt(aim)
    camera.quaternion.slerp(before,1-amount)
    const span=435
    const fov=2*Math.atan(span/(2*camera.position.distanceTo(aim)))*180/Math.PI
    camera.fov=T.MathUtils.lerp(camera.fov,fov,amount)
    camera.setViewOffset(W,H,-dx*(1-amount),-dy*(1-amount),W,H)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  // Hold the chosen patch on its moving joint, even through a change of
  // posture. Pan releases it. At full length keep the feet in frame.
  function followPose(pelvis){
    if(!bearing)return
    if(zoom===full&&!tween){
      nextPoint.set(0,standing.y+.42*Math.min(0,pelvis.position.y-620),pelvis.position.z*.5)
      pivot.add(nextPoint).sub(fullTarget)
      fullTarget.copy(nextPoint)
    }else if(follow){
      if(!follow(nextPoint))return
      const amount=tween?.progress??1
      pivot.addScaledVector(nextPoint,amount).addScaledVector(last,-amount)
      if(tween)tween.target.copy(nextPoint)
      last.copy(nextPoint)
    }else return
    place()
  }
  function animate(end,duration=270){
    const start=performance.now(),from=[yaw,pitch,zoom,dx,dy,...pivot.toArray()]
    const origin=pivot.clone(),target=new T.Vector3().fromArray(end,5)
    const step=()=>{
      const k=duration?T.MathUtils.smoothstep(performance.now()-start,0,duration):1
      step.progress=k
      yaw=T.MathUtils.lerp(from[0],end[0],k)
      pitch=T.MathUtils.lerp(from[1],end[1],k)
      zoom=from[2]*(end[2]/from[2])**k
      dx=T.MathUtils.lerp(from[3],end[3],k)
      dy=T.MathUtils.lerp(from[4],end[4],k)
      pivot.lerpVectors(origin,target,k)
      if(k>=1)tween=null
    }
    tween=Object.assign(step,{target,progress:0})
    if(!duration)step()
  }
  // Follow a joint or a particular deformed vertex. This changes only
  // the lens, never the subject's evidence or the observer's bearing.
  function seek(name,sample,scale,duration=420){
    const target=sample?sample(nextPoint):fullTarget
    if(!target)return false
    region=name
    follow=sample
    last.copy(target)
    animate([yaw,0,scale??full,0,0,...target.toArray()],duration)
    return true
  }
  function measure(x,y){
    place()
    const hit=cast(x,y)
    const anchor=bearing&&hit?.anchor
    follow=anchor?out=>anchor.localToWorld(out.copy(local)):null
    if(anchor){
      last.copy(hit.point)
      anchor.worldToLocal(local.copy(last))
      region=hit.region??hit.part
    }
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
    }else if(follow&&part==='face'){
      anchor.getWorldPosition(axis)
      axis.y=point.y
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
      follow=null
      region='full'
      pivot.copy(fullTarget);zoom=full;dx=dy=pitch=0
      return
    }
    const {point,axis}=measure(u,v)
    pitch=0
    // Blend only on the way back to the establishing shot. Zooming in
    // from the boots must never pull focus up to the chest.
    const fit=next<zoom?clamp((wideAt(next)-wideAt(zoom))/Math.max(.000001,1-wideAt(zoom)),0,1):0
    pivot.copy(axis).lerp(point,T.MathUtils.smoothstep(next,1.5,4)).lerp(fullTarget,fit)
    zoom=next;dx=dy=0
    place()
    point.project(camera)
    dx=(u-(point.x+1)*W/2)*(1-fit)
    dy=(v-(1-point.y)*H/2)*(1-fit)
  }
  function focus(x,y,part,duration){
    const {point}=measure(x,y)
    const next=Math.min(limit,Math.max(part==='hand'?3.25:1.42,zoom*1.53))
    animate([yaw,0,next,0,0,...point.toArray()],duration)
  }
  function pan(x,y){
    tween=null
    follow=null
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
    track(bearing)
    pitch=clamp(pitch+y*.00063/zoom,-.96,.48)
  }
  function turn(id){
    const a=({left:-1,right:1}[id]||0)*Math.PI/6
    const b=({up:1,down:-1}[id]||0)*Math.PI/10
    animate([yaw+a,clamp(pitch+b,-.96,.48),zoom,dx,dy,...pivot.toArray()])
  }
  // Project the top and bottom of the view onto a vertical plane through
  // the inspection pivot. Use the actual pitch and off-centre lens shift.
  const normal=new T.Vector3(),edge=new T.Vector3()
  function framing(){
    if(zoom===full&&!closeGrip)return [0,1]
    normal.subVectors(closeGrip?aim:pivot,camera.position).setY(0)
    const depth=normal.lengthSq(),height=face.y+156
    function edgeAt(y){
      edge.set(0,y,0).unproject(camera).sub(camera.position)
      const towards=normal.dot(edge)
      if(towards<=0)return edge.y>0?0:1
      return clamp(1-(camera.position.y+edge.y*depth/towards)/height,0,1)
    }
    return [edgeAt(1),edgeAt(-1)]
  }
  return {cut,track,apply,followPose,exchangeFocus,zoom:dolly,rotate,pan,focus,seek,turn,framing,point:(u,v)=>[u,v],
    frame:()=>({shot:'orbit',scale:zoom,x:dx,y:dy,yaw:yaw+(bearing?.yaw??0),pitch,standingEye,eye:camera.position.y,region,ratio:zoom/full})}
}
