import * as T from '/three/three.module.js'
import {origin,reach} from './arm-reach.js'
import {graspHandle} from './actor-contacts.js'

const v=(...xyz)=>new T.Vector3(...xyz)
const {smoothstep}=T.MathUtils
const up=v(0,1,0)

// All offsets live in the diner’s frame. The two ends of the stroke follow
// actual head and bowl joints even during a nod or a change of chair.
export function mealSpoon({spine,head,bowl,limbs},thumb){
  const spoon=new T.Group()
  spine.add(spoon)
  const metal=new T.MeshStandardMaterial({color:0xd0c6b3,roughness:.31,metalness:.39,side:T.DoubleSide})
  const cup=new T.Mesh(new T.SphereGeometry(1,20,10,0,2*Math.PI,Math.PI/2,Math.PI/2),metal)
  cup.scale.set(16,8,21)
  const soup=new T.Mesh(new T.SphereGeometry(1,16,8),new T.MeshStandardMaterial({color:0xbd652a}))
  const handle=new T.Mesh(new T.CylinderGeometry(5,3,1,12),metal)
  handle.name='mealSpoonHandle'
  spoon.add(cup,soup,handle)
  const limb=limbs[0]
  const {hand,elbow}=limb
  const towardTip=v(),alongWrist=v(),normal=v(),basis=new T.Matrix4()
  const orientation=new T.Quaternion(),contact=v(18.5,-54,0)
  return meal=>{
    spoon.visible=!!meal
    if(!meal)return
    const {cycle,lift}=meal
    const scoop=smoothstep(cycle,.04,.62)
    const sweep=1-smoothstep(cycle,3.35,4.2)
    const arc=Math.sin(lift*Math.PI)
    const start=spine.worldToLocal(bowl.localToWorld(v(-15,29,26-36*scoop*sweep)))
    const mouth=spine.worldToLocal(head.localToWorld(v(0,14,99)))
    const tip=spoon.position.lerpVectors(start,mouth,lift)
    tip.add(v(-36*arc,21*arc,40*arc))
    soup.scale.set(14,5,18).multiplyScalar(smoothstep(cycle,.34,.65)*(1-smoothstep(cycle,1.79,2)))
    const grip=v(-80,40-64*lift,46+26*lift)
    cup.rotation.y=soup.rotation.y=Math.atan2(grip.x,grip.z)
    handle.position.copy(grip).multiplyScalar(.7)
    handle.position.y-=3
    handle.scale.y=grip.length()*1.25
    handle.quaternion.setFromUnitVectors(up,grip.clone().normalize())
    // Keep the shaft along the palm's thumb axis from scoop to mouth.
    towardTip.copy(grip).normalize().negate()
    alongWrist.crossVectors(up,towardTip).normalize()
    normal.crossVectors(alongWrist,towardTip)
    orientation.setFromRotationMatrix(basis.makeBasis(normal,alongWrist,towardTip))
    const wrist=tip.clone().add(handle.position).addScaledVector(grip,.26)
      .sub(contact.clone().applyQuaternion(orientation))
    reach(limb,spine.localToWorld(wrist),origin)
    hand.quaternion.copy(elbow.getWorldQuaternion(new T.Quaternion())).invert()
      .multiply(spine.getWorldQuaternion(new T.Quaternion())).multiply(orientation)
    graspHandle(limb,thumb)
  }
}
