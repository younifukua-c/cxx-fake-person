import * as T from '/three/three.module.js'
import {smooth,actorScale,depth} from '../core/gait.js'
import {feet} from '../core/room.js'
import {cupSource} from '../core/cup-sources.js'
import {counterHeight} from '../core/kitchen-layout.js'
import {vertical} from './actor-contacts.js'
import {reach,origin} from './arm-reach.js'
import {waterJet} from './water-jet.js'
import {throwStroke} from './throw-pose.js'
import {enamelCup,fraction,lip,radius} from './enamel-cup.js'
import {crankContact,crankPhase,gripYaw} from './stone-well.js'

const v=(...a)=>new T.Vector3(...a)
const dock=v(0,lip,-radius)
// Match the shelf, table and floor mounts in both daily render passes.
const vesselScale=.208
const leanForFill={river:1.14,rain:.82,well:.52,tap:.42,boiled:.28}
const vesselLowering={river:8,rain:26,well:9,tap:6,boiled:6}
export function cupPose(p,cups){
  if(p.holding||p.transfer||p.phonePose||p.serving)return null
  const cup=cups?.find(c=>(c.place==='hand'||c.pickup)&&(c.holder===p.id||c.holder==null&&c.id===p.cupId))
  if(!cup)return null
  const pouring=p.active?.rootWater
  const motion=p.cupMotion,t=pouring?Math.min(1,p.phase/p.active.duration):p.cupProgress||0
  // Keep the lip above the narrow pot until the last drop lands.
  const pour=pouring?smooth(.15,.41,t)*(1-smooth(p.active.ivy?.78:.69,.92,t)):0
  const wave=Math.sin(t*Math.PI)**2
  const sip=motion==='drink'?smooth(.05,.41,t)*(1-smooth(.69,.98,t)):0
  const tip=motion==='drink'?smooth(.32,.6,t)*(1-smooth(.64,.8,t)):0
  const wash=motion==='wash'?wave:0
  const filling=motion==='fill'
  const sink=filling?smooth(cup.pickup ? .31 : .04,.49,t)*(1-smooth(.76,.98,t)):
    motion==='wash'?smooth(.02,.25,t)*(1-smooth(.66,.87,t)):0
  const transfer=cup.pickup?smooth(.01,.31,t)*(1-smooth(.36,filling ? .52 : .95,t)):
    cup.destination==='kitchen'?smooth(.72,.98,t):
    cup.settle!=null?1:motion==='set'?smooth(.05,.91,t):0
  const extend=Math.max(transfer,sink,wash,pour)
  const source=filling?cupSource(p.active?.cupSource):null
  const bend=cup.pickup==='kitchen'?transfer*.11:
    (cup.pickup==='floor'||cup.destination==='floor')?(cup.height?transfer*.49:transfer):
    source?sink*leanForFill[source.kind]:pour*.76
  const amount=pouring?fraction({ml:cup.ml-pouring*smooth(.37,.72,t)}):
    motion==='fill'?smooth(.36,.86,t):motion==='drink'?fraction(cup)*(1-smooth(.43,.76,t)):
    motion==='wash'?fraction(cup)*(1-smooth(.12,.39,t)):fraction(cup)
  return {cup,sip,tip,extend,wash,t,transfer,bend,amount,p,sink,pour,source}
}

// Resolve a surface position in the orthographic actor pass, keeping the
// depth closest to the normal arm reach rather than stretching a limb.
function contactPoint(body,p,base,point){
  const offset=origin(body)
  const scale=actorScale(p)
  const dx=(point[0]-p.x)/scale
  const dy=(point[1]-feet(p))/scale
  base.x=offset.x+dx
  const delta=dy-((base.z-offset.z)*depth-(base.y-offset.y)*vertical)
  base.z+=depth*delta
  base.y-=vertical*delta
  return base
}
function surfacePoint(body,{p,cup,bend}){
  const base=body.localToWorld(bend?v(-110,cup.destination==='floor'?82:0,163):v(-44,660,250))
  if(!cup.contact)return base
  if(cup.pickup==='kitchen'||cup.height){
    const [x,y]=cup.contact,h=cup.height||counterHeight
    return v(x-p.x,h,(y+h*vertical-feet(p))/depth).divideScalar(actorScale(p)).add(origin(body))
  }
  const start=base.clone()
  const end=contactPoint(body,p,base,cup.contact)
  return cup.settle!=null?start.lerp(end,cup.settle):end
}

export function turnCrank({limbs,root},p){
  if(p.cupMotion!=='pump'&&p.active?.cupSource!=='well'||p.zone!=='yard')return
  const t=p.cupProgress
  const weight=smooth(0,.16,t)*(1-smooth(.82,1,t))
  if(!weight)return
  const arm=limbs[1],{hand,elbow,fingers}=arm
  root.updateWorldMatrix(true,true)
  const point=crankContact(crankPhase(p))
  const grip=contactPoint(root,p,root.localToWorld(v(118,800,205)),point)
  const orient=new T.Quaternion().setFromEuler(new T.Euler(0,gripYaw,1.36,'YXZ'))
  const wrist=grip.sub(v(-19,-40,0).applyQuaternion(orient))
  const relaxed=hand.getWorldQuaternion(new T.Quaternion())
  reach(arm,origin(hand).lerp(wrist,weight),origin)
  hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert()
    .multiply(relaxed.slerp(orient,weight))
  for(const finger of fingers)finger.rotation.z+=weight*(-1.36-finger.rotation.z)
  hand.updateWorldMatrix(false,true)
}

export function drinkingHand(rig,thumb){
  const {limbs,spine,head,root:body}=rig
  let model,stream
  const arm=limbs[0]
  const {elbow,hand,fingers}=arm
  const joints=[arm.arm,elbow,hand,thumb,...fingers]
  const last=joints.map(node=>node.quaternion.clone())
  let release=0
  return (pose,dt,p)=>{
    if(stream)stream.mesh.visible=false
    if(!pose){
      if(model)model.root.visible=false
      if(release>0){
        release=p.phonePose||p.holding||p.transfer||p.serving?0:Math.max(0,release-dt)
        const weight=smooth(0,.32,release)
        joints.forEach((node,i)=>node.quaternion.slerp(last[i],weight))
      }
      return
    }
    if(!model){
      model=enamelCup(spine)
      rig.cupHandle=model.handle
    }
    const {cup,sip,tip,extend,wash,t,amount,transfer,sink,pour=0}=pose
    const {root}=model
    root.visible=cup.place==='hand'
    const size=vesselScale/actorScale(p)
    root.scale.setScalar(size)
    const level=fraction(cup)
    root.rotation.set(pour*1.42-tip*(.99-.34*level)-wash*1.3,0,wash*.3*Math.sin(18*t))
    // Rotate about the drinking edge, not the foot of the vessel. Both
    // the handle and the wrist follow that edge while the head nods.
    const lipToMouth=spine.worldToLocal(head.localToWorld(v(0,15,88)))
    const at=v(-82+extend*30,216-extend*56,178+extend*95)
    at.lerp(lipToMouth,sip)
    at.z+=Math.sin(sip*Math.PI)*55
    at.x+=wash*28*Math.sin(t*17)
    if(p.active?.throwItem?.kind==='cup'){
      const {wind,release}=throwStroke(p)
      at.x-=68*wind
      at.y+=96*release-89*wind
      at.z+=145*release-82*wind
    }
    model.fill(amount,cup.dirty&&!(wash&&t>.6),root.rotation.x)
    root.position.copy(at).sub(dock.clone().multiplyScalar(size).applyQuaternion(root.quaternion))
    if(transfer){
      const verticalCup=spine.getWorldQuaternion(new T.Quaternion()).invert()
        .multiply(body.getWorldQuaternion(new T.Quaternion()))
      root.quaternion.slerp(verticalCup,transfer)
      root.position.lerp(spine.worldToLocal(surfacePoint(body,pose)),transfer)
    }
    if(sink){
      const source=pose.source??cupSource('basin')
      const [x,y]=source.spout??source.point
      const height=source.height-vesselLowering[source.kind]
      const basin=v(x-p.x,height,(y-feet(p))/depth).divideScalar(actorScale(p)).add(origin(body))
      root.position.lerp(spine.worldToLocal(basin),sink)
      if(!wash){
        const levelCup=spine.getWorldQuaternion(new T.Quaternion()).invert()
          .multiply(body.getWorldQuaternion(new T.Quaternion()))
        root.quaternion.slerp(levelCup,sink)
        if(source.kind==='river'||source.kind==='well'){
          const angle=source.kind==='river'?1:.62
          const dip=sink*angle*(1-smooth(.52,.76,t))
          root.rotateX(dip)
          model.fill(amount,cup.dirty,dip)
        }
      }
    }
    spine.updateWorldMatrix(true,true)
    // The handle centre belongs to the cup. The palm-to-wrist offset
    // belongs to the wearer and must not grow when a small person lifts it.
    const wrist=root.localToWorld(v(-51-19/size,31,-47/size))
    const reached=reach(arm,wrist.clone(),origin)
    // Very short forearms keep contact with the handle at full extension.
    root.position.add(spine.worldToLocal(reached).sub(spine.worldToLocal(wrist)))
    if(pour&&t>.37&&t<.78){
      stream??=waterJet(body,'Water from cup')
      const start=body.worldToLocal(root.localToWorld(v(0,lip,radius)))
      const units=125/actorScale(p)
      const travel=(p.active.ivy?.14:.3)/p.active.duration
      const front=smooth(.37,.37+travel,t),back=smooth(.68,.68+travel,t)
      const height=start.y-(p.active.ivy?p.active.homeReach.h/actorScale(p):0)
      stream.update(start,height,units,units*.005,.54,.25,p.phase,front,back)
    }
    hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert()
      .multiply(root.getWorldQuaternion(new T.Quaternion()))
    hand.rotateX(-Math.PI/2)
    for(const [i,finger] of fingers.entries()){
      finger.rotation.z=1.06+i*.06
      finger.rotation.x=(i-1.5)*.026
    }
    thumb.rotation.set(.08,0,.54)
    hand.updateWorldMatrix(false,true)
    release=cup.destination ? .32 : 0
    if(release)joints.forEach((node,i)=>last[i].copy(node.quaternion))
  }
}
