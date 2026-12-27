import * as T from '/three/three.module.js'
import {actorScale,depth,smooth,solveLeg} from '../core/gait.js'
import {treeById} from '../core/orchard-branches.js'
import {fruitRadius} from '../core/orchard.js'
import {fruitInHand} from './orchard-fruit.js'
import {fruitPad} from './hand-fruit.js'
import {holdTarget} from './plant-grip.js'
import {reach,socket} from './arm-reach.js'
import {climbPose} from './tree-climb-pose.js'

const {sin,cos,PI}=Math
const {clamp}=T.MathUtils
const v=(...args)=>new T.Vector3(...args)
const progress=p=>clamp(p.phase/p.active.duration,0,1)
const windowAt=(u,a,b,c,d)=>smooth(a,b,u)*(1-smooth(c,d,u))
const climbAt=u=>windowAt(u,.09,.47,.72,.96)

function crotch(pick){
  const fruit=treeById.get(pick.treeId)?.fruit.find(f=>f.id===pick.fruitId)
  if(!fruit?.support)return null
  const {x,z,h,yaw}=fruit.support
  const growth=pick.height/fruit.height
  return {x:x*growth,z:z*growth,h:h*growth,yaw}
}

// World-space elevation, independent of rig scale. Shoulders and feet
// alternate on the ascent, settle to pick, then descend in reverse.
export function harvestLift(p){
  if(p.active?.treeClimb)return p.active.treeClimb.lift
  const pick=p.active?.treePick
  if(!pick?.lift||!p.active.started)return 0
  const fork=crotch(pick)
  if(!fork||fork.h<=14)return 0
  const lift=fork.h-14
  const t=climbAt(progress(p))
  const stride=Math.ceil(lift/55)*PI*2
  return lift*(t-.21*sin(t*stride)/stride)
}

function stepUp(limb,p,pelvis,weight,u,tree,fork,lift){
  const {thigh,shin,boot,sign}=limb
  const scale=actorScale(p)
  const lateral=v(sin(p.heading),0,-cos(p.heading))
  const axis=v(sin(fork.yaw),0,cos(fork.yaw))
  const end=sign*(axis.dot(lateral)<0?-1:1)
  // The ankle rests over the thick middle third of the bough. Its
  // centreline rises 2 units over the 34-unit load-bearing section.
  const plant=v(tree.x+fork.x-p.x,0,(tree.y-p.y)/depth+fork.z).addScaledVector(axis,12*end)
  const shift=sign>0?windowAt(u,.015,.39,.75,.92):windowAt(u,.10,.46,.66,.98)
  const bend=Math.sin(PI*shift)
  const contact={
    side:plant.dot(lateral)/(scale*(p.frameWidth??1)),
    forward:(plant.dot(v(cos(p.heading),0,sin(p.heading)))+bend*17)/scale,
    lift:((fork.h+.71*end)*shift-lift+24*bend)/scale+11*shift
  }
  const solved=solveLeg(contact,pelvis.position.x+thigh.position.x,pelvis.position.y,pelvis.rotation.y,
    -shin.position.y*thigh.scale.y,-boot.position.y*thigh.scale.y*shin.scale.y)
  thigh.rotation.x+=(solved.thigh-thigh.rotation.x)*weight
  thigh.rotation.z+=(solved.side-thigh.rotation.z)*weight
  shin.rotation.x+=(solved.knee-shin.rotation.x)*weight
  boot.rotation.x+=(-solved.thigh-solved.knee+.17*bend-boot.rotation.x)*weight
  boot.rotation.z=-thigh.rotation.z
}

// Find handholds once per step. Independently choosing the nearest
// branch each frame would snap the palm sideways between two forks.
const holds=new WeakMap()
function handhold(tree,base,goal){
  const best=v(),point=v()
  let error=Infinity
  for(const path of [tree.trunk,...tree.arms.map(arm=>arm.path)]){
    for(let i=1;i<path.length;i++){
      const line=new T.Line3(v(...path[i-1]),v(...path[i]))
      line.closestPointToPoint(goal,true,point)
      const cost=point.distanceToSquared(goal)
      if(cost<error){error=cost;best.copy(point)}
    }
  }
  return best.sub(base)
}

function brace(tree,p,pick,u,forward,side){
  const steps=Math.ceil(pick.lift/55)
  if(!holds.has(pick)){
    const base=v(p.x-tree.x,0,(p.y-tree.y)/depth)
    const grip=base.clone().addScaledVector(side,36).addScaledVector(forward,22)
    holds.set(pick,Array.from({length:steps+1},(_,i)=>{
      grip.y=p.height*.94+i*pick.lift/steps
      return handhold(tree,base,grip)
    }))
  }
  const points=holds.get(pick).map(point=>point.clone())
  const t=windowAt(u,.06,.43,.67,.98)
  for(let n=steps;n>0;n--){
    for(let i=0;i<n;i++)points[i].lerp(points[i+1],t)
  }
  return points[0]
}

// The picking grip hands off to the persistent carry pose on completion.
// Cancellation releases only this temporary mesh, keeping the spur intact.
function release(rig){
  if(!rig.harvest)return
  rig.harvest.mesh.removeFromParent()
  rig.harvest.mesh.material.dispose()
  rig.harvest=null
}

// A missed grip must not attach fruit as the hand comes back.
const missed=new WeakSet()

function carryFruit(rig,pick,fruit,pad,scale,u){
  const {hand}=rig.limbs[0]
  if(!rig.harvest){
    const mesh=fruitInHand({...fruit,size:pick.size??fruit.size},pick.stage??'ripe')
    mesh.scale.divideScalar(scale)
    hand.add(mesh)
    rig.harvest={pick,mesh}
  }
  const {mesh}=rig.harvest
  mesh.position.copy(pad)
  // Match the twist at the instant the stalk detaches, then let the
  // wrist turn the fruit into the carrying pose.
  const upright=new T.Quaternion().setFromUnitVectors(v(1,0,0),v(1,0,0).transformDirection(rig.root.matrixWorld))
  const twist=new T.Quaternion().setFromAxisAngle(v(0,1,0),fruit.turn)
  mesh.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion())).invert()
    .multiply(twist.slerp(upright,smooth(.64,.86,u)))
}

export function harvestPose(rig,p){
  const pick=p.active?.started&&p.active.treePick
  const u=pick?progress(p):0
  if(rig.harvest&&(rig.harvest.pick!==pick||u<.64))release(rig)
  if(p.active?.started&&p.active.treeClimb)return climbPose(rig,p,p.active.treeClimb)
  if(!pick)return
  const tree=treeById.get(pick.treeId)
  const fruit=tree?.fruit.find(f=>f.id===pick.fruitId)
  if(!fruit||pick.lift&&!fruit.support)return
  const scale=actorScale(p)
  const {root,spine,head,pelvis,limbs}=rig
  const [right,left]=limbs
  const lift=harvestLift(p)
  const climbing=pick.lift>0
  const support=climbing?windowAt(u,.025,.18,.81,.98):0
  const step=sin(climbAt(u)*Math.ceil(pick.lift/55)*PI+.31)
  const stretch=windowAt(u,climbing?.34:.09,.6,.66,.89)
  const grasp=smooth(.52,.64,u)
  const level=pick.height-lift
  const low=1-smooth(.58,.86,level/p.height)
  const turn=stretch*.14
  spine.rotation.y-=turn
  spine.rotation.x+=.12*support+(.07+.32*low)*stretch
  head.rotation.x+=clamp((.85-level/p.height)*1.6,-.47,.33)*windowAt(u,0,.19,.67,.85)
  head.rotation.y*=1-.87*windowAt(u,0,.21,.69,1)
  const fork=climbing&&crotch(pick)
  if(support&&fork){
    pelvis.position.x+=support*(18*step+16)
    for(const limb of limbs)stepUp(limb,p,pelvis,support,u,tree,fork,lift)
  }
  left.arm.rotation.x-=.16*stretch
  left.arm.rotation.z+=.18*stretch
  right.hand.rotation.z+=.19*grasp
  right.relaxHand?.(.38*grasp)
  for(const [i,finger] of right.fingers.entries())finger.rotation.z+=grasp*(.31+.08*i)
  const forward=v(cos(p.heading),0,sin(p.heading))
  const side=v(forward.z,0,-forward.x)
  // The two-bone solver assumes a uniform scale. Undo the actor's width
  // along its own lateral axis for both targets and restore it before grip.
  const width=root.scale.x
  root.scale.x=1
  root.updateWorldMatrix(true,true)
  const world=point=>{
    point.addScaledVector(side,(1/width-1)*point.dot(side))
    return root.parent.localToWorld(point.divideScalar(scale))
  }
  if(support){
    const contact=brace(tree,p,pick,u,forward,side)
    contact.y-=lift
    reach(left,socket(left.hand).lerp(world(contact),support))
    left.relaxHand?.(.59*support)
  }
  const pad=fruitPad(fruitRadius(pick.size??fruit.size,pick.stage),scale)
  const hold=hand=>pad.clone().applyMatrix4(hand.matrixWorld)
  const goal=v(pick.dx,level,pick.dz)
  const attempt=!rig.harvest&&u>=.64&&!missed.has(pick)
  const tuck=attempt?0:smooth(.65,.93,u)
  const hand=hold(right.hand)
  if(support&&u<.6){
    const grip=forward.clone().multiplyScalar(49).addScaledVector(side,-21)
    grip.y=p.height*(.96+.075*step)
    hand.lerp(world(grip),support*(1-stretch))
  }
  const aim=smooth(climbing?.34:.07,.60,u)
  const target=world(goal)
  if(tuck){
    target.lerp(root.localToWorld(holdTarget(pelvis)),tuck)
    target.y+=6*sin(tuck*PI)/scale
  }
  const reached=reach(right,hand.lerp(target,aim),hold)
  if(attempt&&reached.distanceToSquared(target)>1e-12)missed.add(pick)
  if(width!==1){
    root.scale.x=width
    root.updateWorldMatrix(true,true)
  }
  if(u>=.64&&!missed.has(pick))carryFruit(rig,pick,fruit,pad,scale,u)
}
