import * as T from '/three/three.module.js'
import {actorScale,smooth} from '../core/gait.js'
import {group,v} from './garden-craft.js'
import {eggShell} from './feed-portions.js'
import {firewood,woodSurfaces} from './estate-woodlot.js'
import {origin,reach,shaftFrame} from './arm-reach.js'
import {throwStroke} from './throw-pose.js'

const templates=new WeakMap()
const support=limb=>v(-limb.sign*16,-49,2).applyMatrix4(limb.hand.matrixWorld)

function eggs(a,root){
  const shell=eggShell()
  const shells=[0xe4bf93,0xffecd6,0xdea375,0xf1c893]
  for(const [i,color] of shells.entries()){
    const side=i%2?1:-1
    a.piece(root,shell,'matte',color,side*4.6,5.43,i<2?-4.2:4.2,8,11,8,.12*i,i*1.37,side*.14)
  }
}

function logs(a,root){
  woodSurfaces(a.surfaces)
  for(const [length,height,offset] of [[66,0,-11],[61,0,11],[58,10.6,0]]){
    const log=group(root,-length/2,height,offset)
    log.rotation.set(-Math.PI/2,0,-Math.PI/2)
    firewood(a,log,10.8,length,0)
  }
}

// The floor and hand use the same shell, cut faces, bark and end rings.
// Batch the first instance of each kind once and share its geometry.
export function supplyModel(a,root,{kind}){
  if(!templates.has(a))templates.set(a,new Map())
  const cache=templates.get(a)
  if(!cache.has(kind)){
    const form=new T.Group()
    form.name='Harvest '+kind
    if(kind==='eggs')eggs(a,form)
    else logs(a,form)
    a.flush()
    cache.set(kind,form)
  }
  const model=cache.get(kind).clone()
  root.add(model)
  return model
}

export function supplyPose(rig,p){
  const {root,limbs,pelvis}=rig
  const wood=p.heldSupply.kind==='wood',scale=actorScale(p)
  const centre=v(0,pelvis.position.y+(wood?92:136),wood?227:193)
  if(p.active?.throwItem){
    const {wind,release}=throwStroke(p)
    centre.y+=116*release-76*wind
    centre.z+=139*release-49*wind
  }
  root.updateWorldMatrix(true,true)
  const anchor=rig.returnGrip
  const contact=anchor?anchor.strength*(1-smooth(0,.39,anchor.elapsed)):0
  const goal=root.localToWorld(centre)
  if(contact)goal.lerp(support(limbs[0]),contact)
  for(const limb of limbs){
    const {arm,elbow,hand,sign}=limb
    arm.rotation.set(-.08,0,sign*.21)
    elbow.rotation.set(-1.23,-sign*.32,0)
    arm.updateWorldMatrix(true,true)
    const side=v(sign,0,0).transformDirection(root.matrixWorld)
    const target=goal.clone().addScaledVector(side,(wood?17.5:5.7)/scale)
    reach(limb,target,()=>support(limb))
    const q=shaftFrame(elbow,target,side)
    const pad=v(-sign*16,-49,2).multiply(hand.getWorldScale(v())).applyQuaternion(q)
    reach(limb,target.sub(pad),origin)
    hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert().multiply(q)
    limb.relaxHand?.(wood?.28:.37)
    for(const [i,f] of limb.fingers.entries())f.rotation.z=-sign*((wood?.23:.42)+.04*i)
    hand.updateWorldMatrix(false,true)
  }
}

export function carrySupplies(a){
  const root=group(a.scene),models=new Map()
  root.name='house item supply'
  root.visible=false
  function mount(rig,item){
    if(!models.has(item.kind))models.set(item.kind,supplyModel(a,root,item))
    for(const [id,model] of models)model.visible=id===item.kind
    root.visible=true
    const [left,right]=rig.limbs.map(support)
    root.position.lerpVectors(left,right,.5)
    root.rotation.y=Math.atan2(left.z-right.z,right.x-left.x)
    return root.position.clone()
  }
  mount.hide=()=>{root.visible=false}
  return mount
}
