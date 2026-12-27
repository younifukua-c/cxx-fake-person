import * as T from '/three/three.module.js'
import {smooth,actorScale,depth} from '../core/gait.js'
import {feet} from '../core/walk-plane.js'
import {reach,socket,shaftFrame,origin} from './arm-reach.js'

// Resolve moving grips after the furniture has been posed. Keep renderer
// coordinates out of the action and its checkpoint.
const handles=new WeakMap()
const contact=new T.Vector3()
const up=new T.Vector3(0,1,0)
const grasp=new T.Vector3(31,-53,0)
const curl=[.25,.28,.25,.1]
export const handleSocket=hand=>grasp.clone().applyMatrix4(hand.matrixWorld)
export function trackHandle(mark,node,space){
  if(!mark?.moving)return
  const point=handles.get(mark)??{}
  node.getWorldPosition(contact)
  if(space)space.worldToLocal(contact)
  point.x=contact.x
  point.y=contact.z*depth
  point.h=contact.y
  handles.set(mark,point)
}
function fixture(p){
  const mark=p.active?.homeReach
  return mark?.moving?handles.get(mark):mark
}

// Start after the feet have settled. The pelvis yields first, then the
// fingers close. The leg solver in actor-rig keeps both boot soles planted.
export function homeBend(p,u){
  const target=fixture(p)
  if(!target)return 0
  const moving=p.active.homeReach.moving
  const bend=1-smooth(13,moving?159+.2*p.height:131,target.h)
  return bend*smooth(.03,moving ? .2 : .62,u)
}
export function touchFixture(rig,p,u,dt){
  const {root,spine,head,limbs}=rig
  const target=p.active?.started&&fixture(p)
  // Stop owning the arm as soon as another task takes the hand. Otherwise
  // ease out the last solved reach while the legs straighten under the hips.
  if(target){
    rig.returnGrip??={}
    const moving=p.active.homeReach.moving
    const strength=moving?smooth(.015,.24,u):smooth(.17,.79,u)
    const hold=moving?smooth(.18,.26,u)*(1-smooth(.93,1,u)):smooth(.71,.94,u)
    Object.assign(rig.returnGrip,{target,strength,hold,moving,elapsed:0})
  }else if(!rig.returnGrip||p.active||p.holding||p.transfer||p.cupMotion||
    (rig.returnGrip.elapsed+=dt)>=.39){
    rig.returnGrip=null
    return
  }
  const grip=rig.returnGrip
  const {x,y,h}=grip.target
  const strength=grip.strength*(1-smooth(0,.39,grip.elapsed))
  const hold=grip.hold*(1-smooth(.08,.33,grip.elapsed))
  const [right,left]=limbs
  const low=1-smooth(30,165,h)
  spine.rotation.y-=.16*strength
  head.rotation.x+=strength*(.34*low-.04)
  // A leaf lies flat. Bring the shoulder low enough for a real grip
  // instead of reaching the projected point with a hand above the soil.
  if(grip.target.groundLeaf){
    spine.rotation.x+=.46*strength
    head.rotation.x-=.23*strength
  }
  left.arm.rotation.z+=strength*low*.32
  left.arm.rotation.x-=strength*.17
  const point=new T.Vector3(x-p.x,h,(y-feet(p))/depth)
  root.updateWorldMatrix(true,true)
  root.parent.localToWorld(point.divideScalar(actorScale(p)))
  if(grip.moving){
    const {hand,elbow}=right
    const centre=handleSocket(hand).lerp(point,strength)
    reach(right,centre,handleSocket)
    const orientation=hand.getWorldQuaternion(new T.Quaternion()).slerp(shaftFrame(elbow,centre,up,true),strength)
    const offset=grasp.clone().multiply(hand.getWorldScale(new T.Vector3())).applyQuaternion(orientation)
    reach(right,centre.sub(offset),origin)
    hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert().multiply(orientation)
    hand.updateWorldMatrix(false,true)
    right.relaxHand?.(.83*hold)
    if(right.thumb)right.thumb.rotation.z+=(.95-right.thumb.rotation.z)*hold
    for(const [i,finger] of right.fingers.entries())finger.rotation.z+=((curl[i]??.1)-finger.rotation.z)*hold
    return
  }
  const palm=socket(right.hand)
  reach(right,palm.lerp(point,strength))
  right.relaxHand?.(.52*hold)
  for(const [i,finger] of right.fingers.entries())finger.rotation.z+=hold*(.31+.065*i)
}
