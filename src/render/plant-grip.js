import * as T from '/three/three.module.js'
import {actorScale,smooth} from '../core/gait.js'
import {grip} from './actor-contacts.js'
import {origin,reach,shaftFrame,socket} from './arm-reach.js'
import {handleSocket} from './house-reach.js'
import {plantModel,plantSize} from './plant-model.js'
import {fruitPad} from './hand-fruit.js'
import {throwStroke} from './throw-pose.js'
import {carrySupplies,supplyPose} from './harvest-supply.js'

const v=(...args)=>new T.Vector3(...args)
const daily=new WeakMap(),releases=new WeakMap()
export const bindDailyRig=(node,rig)=>daily.set(node,rig)
export const dailyRig=node=>daily.get(node)
const mouth=rig=>rig.head.localToWorld(v(0,15,88))
const side=item=>Number(item?.kind==='jar'||item?.kind==='gear'&&item.id==='umbrella')
const progress=p=>p.active?.started?p.phase/p.active.duration:0
const tasting=(p,u)=>p.active?.plantBite?smooth(.03,.41,u)*(1-smooth(.62,.95,u)):0

function gripPad(p){
  const item=p.heldPlant
  if(item?.kind==='fruit')return fruitPad(item.radius,actorScale(p))
  return v(...grip)
}

export function holdTarget(pelvis,long=0,sign=-1){
  return v(sign*(180+26*long),pelvis.position.y+55+46*long,226+52*long)
}

function close(limb,size){
  const fruit=size?.fruit
  const curl=fruit?T.MathUtils.clamp(1.2-size.width*.084,.48,1.02):1.28-(size?.width??1)*.08
  limb.relaxHand?.(curl*.74)
  for(const [j,f] of limb.fingers.entries())f.rotation.z=-limb.sign*(curl+.044*j)
  if(limb.thumb)limb.thumb.rotation.z=-limb.sign*(fruit?.67:.91)
}

export function handfulPose(rig,p,u){
  if(p.heldSupply)return supplyPose(rig,p)
  const item=p.heldPlant,throwing=p.active?.started&&p.active.throwItem
  if(!item&&!throwing)return
  if(['feed','cup','cleaner'].includes(throwing?.kind))return
  const {root,head,pelvis,limbs}=rig
  const limb=limbs[side(throwing)],{arm,elbow,hand,sign}=limb
  const size=item&&plantSize(item),pad=gripPad(p)
  const anchor=rig.returnGrip
  const contact=anchor?anchor.strength*(1-smooth(0,.39,anchor.elapsed)):0
  const start=contact?hand.localToWorld(pad.clone()):null
  if(sign>0)pad.x*=-1
  const lift=tasting(p,u)
  head.rotation.x+=lift*.15
  if(p.active?.plantBite?.bad&&u>.64){
    const recoil=Math.sin(Math.PI*(u-.64)/.36)
    head.rotation.y+=recoil*.28*Math.sin(32*(u-.64))
    head.rotation.x-=.16*recoil
  }
  const long=size&&!size.fruit?smooth(12,39,size.height):0
  const at=holdTarget(pelvis,long,sign)
  if(throwing){
    const {wind,release}=throwStroke(p)
    at.x+=sign*76*wind
    at.y+=201*release-133*wind
    at.z+=163*release-241*wind
  }
  // A bent elbow establishes a stable plane before the two-bone solve.
  arm.rotation.set(-.09,0,sign*.13)
  elbow.rotation.set(-1.08,-sign*.27,0)
  hand.rotation.set(0,0,0)
  root.updateWorldMatrix(true,true)
  const axis=v(.36,.82,-.45).normalize()
  if(lift){
    const bite=root.worldToLocal(mouth(rig)).addScaledVector(axis,-size.tip/actorScale(p))
    at.lerp(bite,lift)
    at.z+=Math.sin(Math.PI*lift)*62
  }
  const target=root.localToWorld(at)
  if(contact)target.lerp(start,contact)
  reach(limb,target,node=>pad.clone().applyMatrix4(node.matrixWorld))
  const up=v(-.14,1,.17).lerp(axis,lift).transformDirection(root.matrixWorld)
  const q=shaftFrame(elbow,target,up)
  // Keep a natural wrist on the walk. As the stem approaches the lips,
  // aim the hand's actual grip channel at the bite point.
  if(lift&&!size.fruit)q.slerp(shaftFrame(elbow,target,up,true),lift)
  const offset=pad.multiply(hand.getWorldScale(v())).applyQuaternion(q)
  reach(limb,target.sub(offset),origin)
  hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert().multiply(q)
  close(limb,size)
  hand.updateWorldMatrix(false,true)
}

// The flight renderer reads this immediately after the action settles.
// Return a copy so interpolation cannot move the next frame's hand.
export function lastRelease(scene,id){
  const mark=releases.get(scene)
  if(mark?.id===id)return mark?.position.clone()
}

export function plantGrip(a){
  const {scene}=a,supplies=carrySupplies(a)
  const body=new T.Group()
  body.name='house item plant'
  body.visible=false
  scene.add(body)
  let model,held
  function mount(rig,p){
    const item=p.heldPlant,throwing=p.active?.started&&p.active.throwItem
    if(p.heldSupply){
      const position=supplies(rig,p.heldSupply)
      if(throwing)releases.set(scene,{id:throwing.id,position})
      return
    }
    if(!item&&!throwing)return
    const hand=rig.limbs[side(throwing)].hand
    const centre=gripPad(p)
    if(side(throwing))centre.x*=-1
    centre.applyMatrix4(hand.matrixWorld)
    if(throwing){
      const {kind,id}=throwing
      const position=kind==='leaf'?socket(hand):['jar','house'].includes(kind)?handleSocket(hand):centre
      if(kind==='feed')position.lerp(socket(rig.limbs[1].hand),.5)
      releases.set(scene,{id,position})
    }
    if(!item)return
    if(held!==item){
      model?.dispose()
      held=item
      model=plantModel(body,item)
    }
    body.visible=true
    model.update(item)
    body.position.copy(centre)
    if(item.kind!=='fruit'){
      const shaft=v(0,0,1).transformDirection(hand.matrixWorld)
      body.quaternion.setFromUnitVectors(v(0,1,0),shaft)
      return
    }
    const lift=tasting(p,progress(p))
    const axis=v(1,0,0),direction=axis.clone().transformDirection(rig.root.matrixWorld)
    if(lift){
      const toward=mouth(rig).sub(centre)
      if(toward.lengthSq()>.01)direction.lerp(toward.normalize(),lift).normalize()
    }
    body.quaternion.setFromUnitVectors(axis,direction)
  }
  mount.hide=()=>{
    body.visible=false
    supplies.hide()
  }
  return mount
}
