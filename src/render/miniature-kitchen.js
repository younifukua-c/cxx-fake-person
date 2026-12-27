import * as T from '/three/three.module.js'
import {depth,actorScale} from '../core/gait.js'
import {feet} from '../core/room.js'
import {vertical,graspHandle} from './actor-contacts.js'
import {origin,socket,reach} from './arm-reach.js'
import {mealSpoon} from './meal-spoon.js'
import {worktopPose,knifeEdge} from './worktop-pose.js'
import {servePose,alignDish} from './serving-pose.js'

const {smoothstep,lerp,clamp}=T.MathUtils
const v=(...xyz)=>new T.Vector3(...xyz)

// The compositor draws the exchanged bowl at the midpoint of each pair of
// actual palm sockets. Keep those sockets on opposite parts of the rim.
function pair({p,rig}){
  const [a,b]=p.palms
  return {p,rig,x:p.x+(a[0]+b[0])/2,y:feet(p)+(a[1]+b[1])/2,
    angle:Math.atan2((b[1]-a[1])/depth,b[0]-a[0])}
}

function cup({p,rig,x,y,angle},other,amount){
  const scale=actorScale(p)
  const radius=16*p.height/221
  const contact=p.transfer?.weight??1
  const rotation=angle+amount*(p.task==='offer'?.69:-.69)
  const dx=amount*((other?.x??x)-x)/2,dy=amount*((other?.y??y)-y)/2
  for(const [index,limb] of rig.limbs.entries()){
    const {sign,hand,fingers}=limb
    const [oldX,oldY]=p.palms[index]
    const toX=x+dx+sign*radius*Math.cos(rotation)-p.x
    const toY=y+dy+sign*radius*Math.sin(rotation)*depth-feet(p)
    const before=socket(hand)
    const u=contact*(toX-oldX)/scale,w=contact*(toY-oldY)/scale
    const moved=reach(limb,before.clone().add(v(u,-vertical*w,depth*w))).sub(before)
    p.palms[index]=[oldX+moved.x*scale,oldY+(moved.z*depth-moved.y*vertical)*scale]
    for(const finger of fingers)finger.rotation.z=lerp(finger.rotation.z,-sign*.62,contact)
  }
}

export function placeSoup(carriers){
  if(!carriers.length)return
  const hands=carriers.map(pair)
  const giver=hands.find(h=>h.p.transfer&&h.p.task==='offer')
  const receiver=hands.find(h=>h.p.transfer&&h.p.task==='receive')
  const both=giver&&receiver
  const amount=both?smoothstep(Math.min(giver.p.transfer.extend,receiver.p.transfer.extend),.33,.88):0
  for(const h of hands){
    const other=h===giver?receiver:h===receiver?giver:null
    cup(h,other,other?amount:0)
  }
}

function utensil(holder,knife){
  const wood=new T.MeshStandardMaterial({color:0x7e4529,roughness:.63})
  const steel=new T.MeshStandardMaterial({color:0xc3c6bd,metalness:.33,roughness:.35})
  function shaft(r1,r2,start,end,material){
    const part=new T.Mesh(new T.CylinderGeometry(r1,r2,end-start,12),material)
    part.rotation.x=Math.PI/2
    part.position.z=(start+end)/2
    holder.add(part)
  }
  holder.position.set(22.5,-54,0)
  shaft(7,8,-45,43,wood)
  if(knife){
    shaft(9,9,37,46,steel)
    const blade=new T.Shape()
    blade.moveTo(44,5);blade.lineTo(159,5)
    blade.quadraticCurveTo(146,2-knifeEdge,104,-knifeEdge)
    blade.lineTo(44,-knifeEdge);blade.closePath()
    const part=new T.Mesh(new T.ExtrudeGeometry(blade,{depth:3,bevelEnabled:false}),steel)
    part.rotation.y=-Math.PI/2;part.position.x=1.5
    holder.add(part)
  }else{
    shaft(6,4,-144,-44,steel)
    const scoop=new T.Mesh(new T.SphereGeometry(23,18,10,0,2*Math.PI,Math.PI/2,Math.PI/2),
      new T.MeshStandardMaterial({color:0x9da1a2,side:T.DoubleSide,metalness:.29}))
    scoop.position.set(0,19,-144);scoop.rotation.x=Math.PI/2;scoop.scale.y=.65
    holder.add(scoop)
  }
}

const rimCurl=[.39,.327,.245,.25,.23]

export function kitchenTools(rig,hands){
  const {limbs,bowl,ladle,knife,rifle}=rig
  const thumb=hands[0].thumb,relaxed=thumb.quaternion.clone()
  const spoon=mealSpoon(rig,thumb)
  utensil(knife,true);utensil(ladle,false)
  let anchored=false,service
  rig.worktop=(p,t)=>{
    if(p.serving)service=servePose(rig,p)
    else anchored=worktopPose(rig,p,t)
  }
  function fit(){
    const meal=bowl.visible&&bowl.userData.meal
    bowl.scale.setScalar(meal?.8:1)
    if(!meal)spoon(null)
    if(rifle.visible)return
    if(knife.visible||ladle.visible){
      const {hand}=limbs[0]
      if(!anchored)hand.rotation.x+=knife.visible?.94:-.16
      graspHandle(limbs[0],thumb)
    }
    if(!bowl.visible&&!service)return
    bowl.parent.updateWorldMatrix(true,false)
    const chest=bowl.parent.parent
    const center=v()
    if(service){
      alignDish(rig,service)
      chest.updateWorldMatrix(true,true)
    }else if(meal){
      center.set(50,212+meal.lift*17,163)
    }else{
      const points=limbs.map(({hand})=>{
        hand.updateWorldMatrix(true,false)
        return chest.worldToLocal(socket(hand))
      })
      center.lerpVectors(...points,.5)
      center.z=clamp(center.z,165,308)
      center.y=Math.min(381,center.y+8)
    }
    if(!service)bowl.position.copy(bowl.parent.worldToLocal(chest.localToWorld(center)))
    if(meal){
      chest.updateWorldMatrix(true,true)
      spoon(meal)
    }
    const orientation=bowl.getWorldQuaternion(new T.Quaternion())
    for(const limb of meal?[limbs[1]]:limbs){
      // Fingers run around the outside of the vessel, thumbs above the rim.
      // Fit the wrist rather than twisting the palm after a reach correction.
      const {hand,elbow,sign,fingers}=limb
      // The smaller meal bowl does not shrink the hand around its rim.
      const target=bowl.localToWorld(v((meal?93:87)*sign,-10,-43))
      const grip=service?.grip??1
      if(grip<1)target.lerp(origin(hand),1-grip)
      reach(limb,target,origin)
      const pose=elbow.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation)
      pose.multiply(new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,0,-sign*.61,'ZXY')))
      hand.quaternion.slerp(pose,grip)
      for(const [i,finger] of fingers.entries())finger.rotation.z=-sign*rimCurl[i]
    }
  }
  return {prepare(){
    anchored=false
    service=null
    bowl.quaternion.identity()
    for(const tool of [knife,ladle])tool.quaternion.identity()
    thumb.quaternion.copy(relaxed)
  },fit}
}
