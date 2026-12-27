import * as T from '/three/three.module.js'
import {W,H,clamp} from './lens.js'
import {depth,vertical} from './estate-craft.js'
import {feet} from '../core/walk-plane.js'
import {onEstate} from '../core/property-space.js'
import {grade} from './estate-grade.js'
import {barnOffset} from '../core/barn-ladder.js'
import {harvestLift} from './harvest-motion.js'
import {eyeTarget} from './eye-target.js'
import {mountEyeBody} from './eye-body.js'
import {jumpCompression} from './stride-pose.js'

const wrap=r=>Math.atan2(Math.sin(r),Math.cos(r))
const eyeRatio=.932
const tilt=value=>clamp(value,-1.48,1.39)

// For an upright camera a pixel ray is forward + x * right + y * up.
// Preserve its world elevation first, then its azimuth. Recompute per
// frame so the cursor stays on the target even during damped zoom.
function anchoredAngles(yaw,pitch,x,y,from,to){
  const a=x/from,b=y/from,c=x/to,d=y/to
  const elevation=(Math.sin(pitch)+b*Math.cos(pitch))/Math.hypot(1,a,b)
  const s=elevation*Math.hypot(1,c,d)/Math.hypot(1,d)
  const angle=Math.asin(clamp(s,-1,1))
  const other=Math.sign(angle)*Math.PI-angle
  const before=pitch+Math.atan(b)
  const nearest=Math.abs(other-before)<Math.abs(angle-before)?other:angle
  const next=tilt(nearest-Math.atan(d))
  const heading=(p,u,v)=>Math.atan2(u,Math.cos(p)-v*Math.sin(p))
  return [wrap(yaw+wrap(heading(pitch,a,b)-heading(next,c,d))),next]
}
export function eyePosition(person,point){
  const [x,y]=onEstate(person.zone,person.x,feet(person))
  const h=grade(x,y,person.zone)
  const body=person.height||220
  point.set(x,h+body*(person.bed?.23:person.seat?.71:eyeRatio),(y+h*vertical)/depth)
  if(person.onLoft||person.active?.ladder){
    const [dx,lift,dz]=barnOffset(person)
    point.x+=dx;point.y+=lift;point.z+=dz
  }
  if(person.active?.treePick||person.active?.treeClimb)point.y+=harvestLift(person)
  return point
}

// Free look owns the gaze only. The walk motor still owns heading, limbs,
// collision and the final approach to a fixture.
export function eyeCamera(){
  const camera=new T.PerspectiveCamera(65,W/H,1.7,7200)
  const aim=new T.Vector3(),origin=new T.Vector3(),nodes=new Map()
  const pick=eyeTarget(camera)
  let anchor
  let jumpOffset=0
  let yaw=0,pitch=-.15,zoom=1,hero,subject,last,trackSubject=false,ignoredReach,stoop=0
  function reset(){
    anchor=null
    yaw=hero?.heading??0
    pitch=-.15
    zoom=1
    trackSubject=!!subject
  }
  function connect(person){
    hero=person
    jumpOffset=0
    nodes.clear()
    last=subject=null
    reset()
    camera.zoom=1
    camera.updateProjectionMatrix()
  }
  function pan(dx,dy){
    const k=.00222/camera.zoom
    yaw=wrap(yaw+dx*k)
    pitch=tilt(pitch-dy*k)
    trackSubject=false
    ignoredReach=hero?.active?.homeReach
    if(hero&&!hero.walking&&!hero.active&&!hero.seat&&!hero.bed&&!subject)hero.target=yaw
  }
  function focus(p){
    anchor=null
    subject=p
    trackSubject=!!p
    zoom=1
  }
  function direction(x,z){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    return [-z*c-x*s,x*c-z*s].map(v=>Math.abs(v)<1e-5?0:v)
  }
  function track(t){
    const dt=last===null?.1:clamp(t-last,0,.12)
    eyePosition(hero,origin)
    // Do not smooth the floor position through a jamb. Smooth changes in
    // eye height independently when sitting, climbing or stepping down.
    origin.y+=2.5*(hero.gait?.stepRise||0)-1.7*Math.abs(hero.gait?.squeeze||0)
    // The previous frame may have followed a bend after the rig was posed.
    const old=camera.position.y+stoop-jumpOffset
    stoop=0
    camera.position.copy(origin)
    if(last!==null)camera.position.y=T.MathUtils.damp(old,origin.y,12,dt)
    // Apply the foot trajectory after smoothing the terrain so the camera
    // follows takeoff and landing on the same frame as the visible body.
    jumpOffset=hero.jump?hero.jump.height-11*jumpCompression(hero.jump):0
    camera.position.y+=jumpOffset
    const reach=hero.active?.homeReach
    if(trackSubject||(!subject&&reach&&reach!==ignoredReach)){
      if(trackSubject)eyePosition(subject,aim).y-=24
      else{
        const [x,y]=onEstate(hero.zone,reach.x,reach.y)
        const ground=grade(x,y,hero.zone)
        aim.set(x,ground+reach.h,(y+ground*vertical)/depth)
      }
      const delta=aim.sub(camera.position)
      const distance=Math.max(1,Math.hypot(delta.x,delta.z))
      const k=1-Math.exp(-dt*13)
      yaw=wrap(yaw+k*wrap(Math.atan2(delta.z,delta.x)-yaw))
      pitch+=k*(clamp(Math.atan2(delta.y,distance),-1.48,1.39)-pitch)
    }
    last=t
    if(camera.zoom!==zoom){
      const from=camera.zoom
      camera.zoom=T.MathUtils.damp(camera.zoom,zoom,18,dt)
      if(Math.abs(camera.zoom-zoom)<.002)camera.zoom=zoom
      if(anchor)[yaw,pitch]=anchoredAngles(yaw,pitch,anchor.x,anchor.y,from,camera.zoom)
      if(camera.zoom===zoom)anchor=null
      camera.updateProjectionMatrix()
    }
    camera.rotation.set(pitch,-yaw-Math.PI/2,0,'YXZ')
    camera.updateMatrixWorld()
    return onEstate(hero.zone,hero.x,feet(hero))
  }
  function mount(scene,renderer,figures,people,t,props){
    lens.scene=scene
    lens.renderer=renderer
    nodes.clear()
    lens.beginNearby?.()
    const detail=lens.detail
    figures.forEach((node,i)=>{
      const p=people[i]
      if(p===hero){
        stoop=mountEyeBody(camera,node,p,props?.life,!subject&&(!ignoredReach||p.active?.homeReach!==ignoredReach))
        return
      }
      if(!node.visible)return
      const nearby=p.id!==detail?.id&&lens.nearby?.(node,p,t,props,props?.speaker===p.id?props.speech:0)
      if(nearby)node.visible=false
      nodes.set(p.id,nearby||node)
    })
    if(detail){
      const node=nodes.get(detail.id)
      detail.update(node??null)
      if(node){
        node.visible=false
        nodes.set(detail.id,detail.root)
      }
    }
    renderer.localClippingEnabled=true
    pick.attach(scene,renderer,nodes)
  }
  const lens={camera,nodes,track,connect,focus,pan,direction,mount,cut:reset,
    zoom(factor,u=W/2,v=H/2){
      const next=clamp(zoom*factor,1,12)
      if(next===zoom)return
      const slope=Math.tan(camera.fov*Math.PI/360)
      const dx=(2*u/W-1)*camera.aspect*slope,dy=(1-2*v/H)*slope
      anchor=dx||dy?{x:dx,y:dy}:null
      if(anchor){
        trackSubject=false
        ignoredReach=hero?.active?.homeReach
      }
      zoom=next
    },
    frame:()=>({shot:'eyes',scale:camera.zoom,heading:yaw,pitch}),
    sighted:pick.sighted,
    hit:pick.hit,point:pick.point}
  return lens
}
