import * as T from '/three/three.module.js'
import {actions} from '../core/actions.js'
import {skeleton} from '../core/actor-spec.js'
import {depth} from '../core/gait.js'
import {inspectionProps} from './inspection-motion-props.js'
import {lapCloth} from './inspection-motion-cloth.js'
import {bindTrouserLeg} from './inspection-motion-trousers.js'

// The simulated feet can have world coordinates for one frame before the
// first walking tick supplies the two hip-relative reach targets.
function presentGait(gait){
  if(gait.legs.every(leg=>Number.isFinite(leg.forward+leg.side)))return gait
  const lateral=Math.sin(gait.yaw),front=Math.cos(gait.yaw)
  const legs=gait.legs.map(leg=>{
    const dx=(leg.x-gait.x)/gait.scale,dz=(leg.y-gait.y)/(gait.scale*depth)
    return {...leg,side:lateral*dx-front*dz,forward:front*dx+lateral*dz}
  })
  return {...gait,legs}
}

// The gait solver plants soles at zero. The unanimated portrait uses
// its own floor. Let the scene choose the same frame as the pose solver.
function usesGait(p){
  return p?.gait?.legs?.length===2&&!!(p.gesture||actions[p.task])
}

function limbBinding({arm,elbow,hand,thigh,shin,boot,thumb}){
  const shoulder=arm.position.y
  const trousers=bindTrouserLeg(thigh,shin)
  const resting=[thigh,shin,boot,thumb].map(node=>[node,node.rotation.clone()])
  const sleeve=[arm,elbow,hand].map(node=>[node,node.quaternion.clone()])
  const fit=()=>boot.userData.fitShaft?.(boot,1/boot.scale.x,1/boot.scale.z)
  return {
    save(){for(const [node,q] of sleeve)q.copy(node.quaternion)},
    restore(){
      for(const [node,q] of sleeve)node.quaternion.copy(q)
      // Tool and hand-off contacts win over the fitting pose. Rejoin
      // the two halves at that final angle without moving the hand.
      elbow.userData.fitSleeve?.()
    },
    follow(reaching){
      if(!reaching)arm.position.y+=shoulder-skeleton.shoulderY
      trousers?.pose()
      fit()
    },
    reset(){
      arm.position.y=shoulder
      for(const [node,rotation] of resting)node.rotation.copy(rotation)
      trousers?.reset()
      fit()
    }
  }
}

// The detailed phone is mounted and driven after this pass. Mark the hand
// reserved for the body solver without playing a second pocket animation.
const reserved=Object.freeze({phase:'rest',pose:0})
export function inspectionMotion(person){
  const {rig,fitMotion}=person
  const {root,pelvis,spine,limbs}=rig
  const bindings=limbs.map(limbBinding)
  const lap=lapCloth(person)
  // The rig's clothing hook runs after the gait, before the stock and
  // projected palm sockets are aligned. Preserve the tailored shoulder root.
  const drape=rig.drape
  rig.drape=(limbs,lean)=>{
    bindings.forEach((binding,i)=>binding.follow(i===0&&rig.returnGrip))
    drape?.(limbs,lean)
  }
  const {smoothstep}=T.MathUtils
  let props,last,owner
  function reset(){
    if(!owner)return
    props.reset()
    rig.returnGrip=null
    lap.reset()
    for(const binding of bindings)binding.reset()
    pelvis.quaternion.identity()
    root.rotation.y=0
    owner=last=undefined
  }
  function motion(p,t,world,removed=false,progress=0,exchange){
    if(!usesGait(p)){
      reset()
      return false
    }
    if(owner&&owner!==p)reset()
    const time=p.elapsed??t
    const dt=last==null||time<last ? .12 : Math.min(.12,time-last)
    owner=p
    last=time
    props??=inspectionProps(rig)
    props.prepare(p,world)
    const release=removed?1-progress:progress
    const carrying=release>0
    lap.reset(!carrying)
    // actorRig records projected palms. Keep those temporary coordinates
    // isolated from the hall's shared handoff and interaction hit targets.
    const phone=p.phonePose||p.gesture==='phone'||p.gesture==='use'
    const frame={...p,elapsed:time,gait:presentGait(p.gait),phonePose:phone?reserved:null}
    if(carrying)for(const binding of bindings)binding.save()
    spine.position.x=0
    rig.update(frame,dt)
    // The fitted head and the overhead mesh have different neutral pitch.
    // Level the gaze at rest and fade out the correction as the chin lowers.
    const pitch=rig.head.rotation.x+spine.rotation.x
    const correction=person.gazePitch??(person.face?.isMesh ? .165 : .092)
    rig.head.rotation.x+=correction*(1-smoothstep(pitch,.01,.33))
    const action=p.gesture||actions[p.task].pose
    const tool=p.active?.treePick||p.active?.treeClimb||p.active?.started&&p.active?.chore
    props.finish(frame,dt)
    // The jacket pose owns only the free arm. Keep the wrist that just
    // positioned the carried prop, including its fingers under the cuff.
    if(carrying){
      if(rig.rifle.visible)bindings[1].save()
      if(exchange?.remove){
        const side=rig.rifle.visible?limbs[0].sign:exchange.side
        const hold=smoothstep(release,.45,.94)*(1-smoothstep(exchange.progress,.83,.93))
        for(const limb of limbs)limb.hand.userData.fabricGrip=limb.sign===side?hold:0
      }
    }
    // Worktop, cleaning and farm reaches have already placed a hand or
    // utensil against a surface. Tailoring may refit the cuff, not the reach.
    const contact=rig.knife.visible||rig.ladle.visible||p.serving||p.doorAction||p.feedCarry||
      p.active?.ladder||p.housework||p.fishing?.tool||p.fishing?.craft||p.active?.started&&p.active.floorTool
    const occupied=contact||rig.rifle.visible||tool||carrying||rig.bowl.visible||rig.cupPose||
      p.cupMotion==='pump'||rig.returnGrip
    if(fitMotion){
      // Keep solved world-space reaches intact while binding the scanned
      // fingers, elbow seams and coat hem to the day's actual bend.
      if(occupied&&!carrying)for(const binding of bindings)binding.save()
      fitMotion(release)
      if(occupied)for(const binding of bindings)binding.restore()
    }else if(carrying)for(const binding of bindings)binding.restore()
    lap.update(carrying)
    root.rotation.y=0
    if(!phone){
      const intent=['clean','cut','serve','stir','write','dishes','eat','rummage'].includes(action)
      const down=carrying?smoothstep(release,0,.5)*(1-smoothstep(release,.5,1)):
        intent||tool||rig.bowl.visible||rig.cupPose?.extend ? .56 : .12
      person.glanceDown?.(down,.56*p.gait.turn)
    }
    if(carrying)person.settle?.()
    return true
  }
  motion.usesGait=usesGait
  motion.reset=reset
  return motion
}
