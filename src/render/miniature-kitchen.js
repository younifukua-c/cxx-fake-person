import * as T from '/three/three.module.js'
import {depth,height} from '../core/gait.js'
import {feet} from '../core/room.js'
import {palm,vertical} from './actor-contacts.js'

const {smoothstep,lerp,clamp}=T.MathUtils
const v=(...xyz)=>new T.Vector3(...xyz)
const origin=node=>v().setFromMatrixPosition(node.matrixWorld)
const socket=hand=>v(...palm).applyMatrix4(hand.matrixWorld)
const view=v(0,depth,vertical)

// Rotate the two existing bones in their parents' frames. The old elbow
// chooses the bend plane, so a transfer cannot flip the arm at full reach.
function aim(bone,from,to){
  const inv=bone.parent.getWorldQuaternion(new T.Quaternion()).invert()
  const turn=new T.Quaternion().setFromUnitVectors(
    from.normalize().applyQuaternion(inv),to.normalize().applyQuaternion(inv))
  bone.quaternion.premultiply(turn)
  bone.updateWorldMatrix(false,true)
}

function reach({arm,elbow,hand},target,end=socket){
  const shoulder=origin(arm),joint=origin(elbow),tip=end(hand)
  const a=joint.distanceTo(shoulder),b=tip.distanceTo(joint)
  const axis=target.clone().sub(shoulder)
  const limit=a+b-3
  // Keep the projected contact while there is still room along the view
  // ray. An unreachable point must never lengthen the forearm.
  const z=axis.dot(view)
  const available=Math.sqrt(Math.max(0,limit*limit-axis.lengthSq()+z*z))
  axis.addScaledVector(view,clamp(z,-available,available)-z)
  const d=clamp(axis.length(),Math.abs(a-b)+2,limit)
  axis.normalize()
  const along=(d*d+a*a-b*b)/(2*d)
  const bend=joint.clone().sub(shoulder).projectOnPlane(axis).normalize()
  const next=bend.multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along)
  aim(arm,joint.sub(shoulder),next.clone())
  aim(elbow,end(hand).sub(origin(elbow)),axis.multiplyScalar(d).sub(next))
  return end(hand)
}

// The compositor draws the exchanged bowl at the midpoint of each pair of
// actual palm sockets. Keep those sockets on opposite parts of the rim.
function pair({p,rig}){
  const [a,b]=p.palms
  return {p,rig,x:p.x+(a[0]+b[0])/2,y:feet(p)+(a[1]+b[1])/2,
    angle:Math.atan2((b[1]-a[1])/depth,b[0]-a[0])}
}

function cup({p,rig,x,y,angle},other,amount){
  const scale=height(p)/1100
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
    blade.quadraticCurveTo(146,-22,104,-24)
    blade.lineTo(44,-24);blade.closePath()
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
const handleCurl=[.315,.405,.36,.245,.22]

export function kitchenTools({limbs,bowl,ladle,knife,rifle},hands){
  const thumb=hands[0].thenar.parent,relaxed=thumb.quaternion.clone()
  utensil(knife,true);utensil(ladle,false)
  const shape=[[0,-28],[43,-28],[54,-21],[68,-5],[79,24],[78,28],[73,28],[64,0],[44,-20],[0,-20]]
  const dish=new T.Mesh(new T.LatheGeometry(shape.map(([x,y])=>new T.Vector2(x,y)),36),
    new T.MeshStandardMaterial({color:0xe6d6b9,side:T.DoubleSide,roughness:.39}))
  const rim=new T.Mesh(new T.TorusGeometry(76,3.4,8,36),new T.MeshStandardMaterial({color:0x263b40}))
  rim.rotation.x=Math.PI/2;rim.position.y=27
  bowl.add(dish,rim)
  function fit(){
    if(rifle.visible)return
    if(knife.visible||ladle.visible){
      const {hand,fingers}=limbs[0]
      hand.rotation.x+=knife.visible?.94:-.16
      thumb.rotation.set(-.67,0,.61)
      for(const [i,finger] of fingers.entries())finger.rotation.z=handleCurl[i]
    }
    if(!bowl.visible)return
    bowl.parent.updateWorldMatrix(true,false)
    const chest=bowl.parent.parent
    const points=limbs.map(({hand})=>{
      hand.updateWorldMatrix(true,false)
      return chest.worldToLocal(socket(hand))
    })
    const center=v().lerpVectors(...points,.5)
    center.z=clamp(center.z,165,308)
    center.y=Math.min(381,center.y+8)
    bowl.position.copy(bowl.parent.worldToLocal(chest.localToWorld(center)))
    const orientation=bowl.getWorldQuaternion(new T.Quaternion())
    for(const limb of limbs){
      // Fingers run around the outside of the vessel, thumbs above the rim.
      // Fit the wrist rather than twisting the palm after a reach correction.
      const {hand,elbow,sign,fingers}=limb
      const target=bowl.parent.localToWorld(bowl.position.clone().add(v(87*sign,-10,-43)))
      reach(limb,target,origin)
      hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert().multiply(orientation)
      hand.rotateZ(-sign*.61)
      hand.rotateX(-Math.PI/2)
      for(const [i,finger] of fingers.entries())finger.rotation.z=-sign*rimCurl[i]
    }
  }
  return {prepare(){thumb.quaternion.copy(relaxed)},fit}
}
