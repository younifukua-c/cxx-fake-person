import * as T from '/three/three.module.js'
import {gearHeight} from '../core/coat-hooks.js'
import {ease,gearMotion,settle,stow} from './gear-motion.js'
import {animateLanding} from './toss-motion.js'
import {flightOf} from '../core/hand-state.js'
import {skeleton} from '../core/actor-spec.js'
import {grip} from './actor-contacts.js'
import {reach,origin} from './arm-reach.js'
import {coatRack,fieldTorch,walkingUmbrella} from './gear-models.js'
import {oilskin} from './gear-raincoat.js'
import {fitInCabinet} from './bedroom-rack.js'
import {carryHousehold} from './house-carry.js'
import {spiceJar} from './spice-rack.js'
import {handleSocket} from './house-reach.js'
import {dailyRig,lastRelease,plantGrip} from './plant-grip.js'
import {heldTool} from './throw-pose.js'

export {gearHeight}
const {PI,sin}=Math
const up=new T.Vector3(0,1,0)
const bindings=new WeakMap()

// Cast supplies the actor node, not the inspection portrait. Follow the same
// skeleton that is already posed, without inserting gear into a portrait cell.
function joints(node){
  if(bindings.has(node))return bindings.get(node)
  const spine=node.getObjectByName('body')?.parent.parent
  if(!spine)return
  const head=spine.children.find(o=>o.isGroup&&o.position.y>400)
  const limbs=[-1,1].map(sign=>{
    // Gait lifts either shoulder by several units during a stride.
    const arm=spine.children.find(o=>o.isGroup&&o.position.x*sign>0&&
      Math.abs(o.position.y-skeleton.shoulderY)<28)
    const elbow=arm?.children.find(o=>o.isGroup&&o.position.y===-skeleton.upperArm)
    const hand=elbow?.children.find(o=>o.isGroup&&o.position.y===-skeleton.forearm)
    const fingers=hand?.children.filter(o=>o.isGroup&&o.position.y===-42)
    return {sign,arm,elbow,hand,fingers}
  })
  if(!head||limbs.some(limb=>!limb.hand))return
  const rig={root:spine.parent.parent,spine,limbs,head}
  bindings.set(node,rig)
  return rig
}

// Bring the palm to the grip and close the fingers with the existing two-
// bone solver. The object then follows the solved palm, even at full reach.
function grasp(rig,root,index,x,y,z,axis,weight,free){
  const limb=rig.limbs[index],{elbow,hand,sign,fingers}=limb
  const target=new T.Vector3(x,y,z).applyMatrix4(rig.root.matrixWorld)
  // A scripted action may already own the wrist while the canopy folds.
  // Retract along its usual arc without overriding the action's solved arm.
  if(!free){root.position.lerp(target,weight);return}
  const joints=[limb.arm,elbow,hand]
  const start=weight<1?joints.map(o=>o.quaternion.clone()):null
  const pad=new T.Vector3(-sign*grip[0],grip[1],grip[2])
  reach(limb,target,o=>pad.clone().applyMatrix4(o.matrixWorld))
  const forward=target.clone().sub(origin(elbow)).normalize()
  const across=axis.applyQuaternion(root.quaternion).projectOnPlane(forward)
  if(across.lengthSq()<1e-4)across.copy(up).projectOnPlane(forward)
  const side=across.normalize().clone().cross(forward).normalize()
  const turn=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side,forward.negate(),across))
  // This pass runs after estate-view has scaled the figure into world units.
  // Subtract a scaled wrist pad, not the full-size miniature hand.
  const offset=pad.clone().multiplyScalar(rig.root.parent.scale.x).applyQuaternion(turn)
  reach(limb,target.sub(offset),origin)
  hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert().multiply(turn)
  if(start)joints.forEach((o,i)=>o.quaternion.slerp(start[i],1-weight))
  limb.arm.updateWorldMatrix(false,true)
  for(const [i,finger] of fingers.entries()){
    finger.rotation.z+=weight*(-sign*(1.18+i*.044)-finger.rotation.z)
  }
  root.position.lerp(pad.applyMatrix4(hand.matrixWorld),weight)
}

export function estateGear(a){
  coatRack(a)
  const umbrella=walkingUmbrella(a),flashlight=fieldTorch(a),raincoat=oilskin(a)
  const models={umbrella,flashlight,raincoat}
  const progress={umbrella:gearMotion(.65),flashlight:gearMotion(.38),raincoat:gearMotion(1.08)}
  const motion={}
  const cover=new T.Vector4(),canopyAxis=new T.Vector3()
  let time=0,wet=0
  const jars=new Map()
  const mountPlant=plantGrip(a)
  let owner,jar
  function step(life,player,t){
    time=t??0
    owner=player
    mountPlant.hide()
    if(jar)jar.visible=false
    const held=life.pantry?.held
    if(held&&!jars.has(held)){
      const grip=new T.Group()
      grip.visible=false
      a.scene.add(grip)
      spiceJar(a,grip,held).position.y=-8
      a.flush()
      jars.set(held,grip)
    }
    jar=jars.get(held)
    cover.set(0,0,0,0)
    canopyAxis.set(0,1,0)
    flashlight.light(false)
    for(const id in models){
      const item=life?.gear?.[id],model=models[id]
      const state=motion[id]=item&&progress[id](item,time)
      if(flightOf(item))state.carry=state.draw=0
      model.root.visible=!!item&&!item.carrier&&fitInCabinet(a.scene,model,item,state)&&(!item.held||!state.carry)
      if(!model.root.visible)continue
      if(id==='raincoat')raincoat.dress(null,state,0,time)
      else{
        settle(model.root,{...state,carry:0})
        if(id==='umbrella'){
          model.deploy(0,0)
          model.drip(time,0,0)
          model.frame.position.set(state.hanging?7:0,-51,0)
        }else model.loop.visible=!state.stored
      }
      animateLanding(a.scene,model.root,item)
    }
    const rain=player?.rainExposure??0
    const surface=player?.clothing?.surface??0
    const target=Math.min(1,surface+(rain?Math.max(rain,life.soilWater??0):0))
    const dt=motion.raincoat?.dt??0
    if(motion.raincoat?.reset)wet=surface
    else if(dt)wet+=(target-wet)*(1-Math.exp(-dt*(target>wet?1.8:.16)))
  }
  step.cover=cover
  step.canopyAxis=canopyAxis
  step.mount=(node,p)=>{
    if(!node.visible||!jar&&!p.houseCarry&&!p.heldPlant&&!p.active?.throwItem&&
      !motion.raincoat?.carry&&!motion.flashlight?.carry&&!motion.umbrella?.carry)return
    const rig=dailyRig(node)??joints(node)
    if(!rig)return
    rig.spine.updateWorldMatrix(true,true)
    mountPlant(rig,p)
    if(p.houseCarry)carryHousehold(a.scene,models,rig,p,grasp,time)
    if(p!==owner)return
    const yaw=rig.root.rotation.y
    const sway=sin(time*2.14)*(p.walking?.026:.008)
    const free=!p.active&&!p.holding&&!p.transfer&&!p.cupMotion
    if(jar){
      jar.visible=true
      jar.rotation.y=yaw
      if(free)grasp(rig,jar,1,175,625,236,new T.Vector3(0,1,0),1,true)
      else jar.position.copy(handleSocket(rig.limbs[1].hand))
    }
    if(motion.umbrella?.carry){
      const state=motion.umbrella
      const {root,frame}=umbrella
      root.visible=true
      const draw=ease(state.draw,.12,.58)
      const grip=ease(state.draw,0,.15)
      const open=ease(state.draw,.54,1)
      umbrella.deploy(open,wet)
      frame.position.set(state.hanging?7*(1-state.carry):0,-51*(1-state.carry),0)
      // Hook at the shoulder, tip down. The shaft swings outside the left
      // arm before it rises, so the closed tip cannot cross the head.
      stow(rig,root,84,327,-169,PI+.39)
      if(grip>0){
        const turn=new T.Quaternion().setFromEuler(new T.Euler(-.19+sway,yaw,.21+sway,'YXZ'))
        root.quaternion.slerp(turn,draw)
        const arc=4*draw*(1-draw)
        grasp(rig,root,1,84+81*draw+174*arc,981+68*arc,-169+353*draw,new T.Vector3(0,1,0),grip,free)
      }
      settle(root,state)
      umbrella.drip(time,wet,open)
      if(open>0){
        canopyAxis.applyQuaternion(root.quaternion)
        cover.set(root.position.x+110*canopyAxis.x,root.position.y+110*canopyAxis.y,
          root.position.z+110*canopyAxis.z,79*sin(PI*.5*open))
      }
    }
    if(motion.flashlight?.carry){
      const state=motion.flashlight
      const {root,loop,light}=flashlight
      root.visible=true
      loop.visible=!state.stored&&state.carry<.46
      stow(rig,root,-135,48,-58,0,PI/2)
      const draw=ease(state.draw,.17,1),grasping=ease(state.draw,0,.2)
      if(grasping>0){
        const turn=new T.Quaternion().setFromEuler(new T.Euler(.41+sway,yaw,.05,'YXZ'))
        root.quaternion.slerp(turn,draw)
        grasp(rig,root,0,-135-41*draw-85*4*draw*(1-draw),702+128*draw,-58+325*draw,
          new T.Vector3(0,0,1),grasping,free)
      }
      settle(root,state)
      if(draw>.64&&free)light(true)
    }
    if(motion.raincoat?.carry){
      raincoat.root.visible=true
      raincoat.dress(rig,motion.raincoat,wet,time,p,[motion.flashlight?.draw,motion.umbrella?.draw])
    }
    const thrown=p.active?.started&&p.active.throwItem
    if(thrown)heldTool(a.scene,models,thrown,yaw,lastRelease(a.scene,thrown.id))
  }
  return step
}
