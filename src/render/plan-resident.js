import * as T from '/three/three.module.js'
import {residentModel} from './resident-model.js'
import {inspectionGesture} from './inspection-gesture.js'
import {placeDetail,solveInRigSpace} from './eye-detail.js'
import {restingPose} from './bedroom-pose.js'
import {reach,socket} from './arm-reach.js'
import {uploadMaps,yieldToFrame} from './estate-upload.js'
import {inspectionHandoff} from './inspection-handoff.js'
import {previewPose} from './inspection-preview.js'
import {skeleton} from '../core/actor-spec.js'

// The paired transfer and household props are solved on the ordinary
// world rig, after the actor's gait. Match the palm sockets without moving
// either the present or its receiver, and do not settle the transfer twice.
function alignHands(rig,daily){
  for(const [i,limb] of rig.limbs.entries()){
    const from=daily.limbs[i].hand
    from.updateWorldMatrix(true,false)
    limb.arm.updateWorldMatrix(true,true)
    const turn=limb.elbow.getWorldQuaternion(new T.Quaternion()).invert()
    limb.hand.quaternion.copy(turn.multiply(from.getWorldQuaternion(new T.Quaternion())))
    limb.hand.updateWorldMatrix(false,true)
    reach(limb,socket(from))
    limb.elbow.userData.fitSleeve?.()
  }
}

export function planResident(scene,person){
  let mount,phone,side
  const {rig}=person
  const handoff=inspectionHandoff(person)
  function hide(){
    if(mount)mount.root.visible=false
  }
  function show(node,daily,p,t,props){
    if(mount?.subject!==p){
      mount?.dispose()
      phone?.reset()
      person.motion.reset()
      mount=placeDetail({scene:node.userData.figureCell?node.parent:scene},person,p,true)
      mount.root.name='Plan resident '+p.id
    }
    mount.pose(()=>{
      // The single-night compositor scales the whole cell when painting.
      if(node.userData.figureCell)mount.root.scale.multiplyScalar(skeleton.units/p.height)
      const facing=Math.cos(p.heading)
      const preview=previewPose(p),exchange=preview?.exchange
      const amount=exchange?.remove?Math.min(1,exchange.progress/.67):0
      const removed=amount===1,progress=removed?0:amount
      handoff.reset()
      person.pose(p,t,0,removed,progress,facing)
      person.complexion(p.rainExposure??0,-1,p)
      solveInRigSpace(person.root,()=>person.motion(p,t,props,removed,progress,exchange))
      if(p.bed){
        mount.root.quaternion.copy(node.quaternion)
        restingPose(rig,p)
      }
      const sharedBowl=props?.soup?.owner===p.id
      if(sharedBowl)rig.bowl.visible=false
      if(p.transfer||p.houseCarry||sharedBowl)alignHands(rig,daily)
      if(p.phonePose||p.gesture==='phone'||p.gesture==='use'||phone){
        const next=p.phoneHand??p.profile.appearance.phoneHand??'left'
        if(side!==next){
          phone?.reset()
          side=next
          phone=inspectionGesture(person,side)
        }
        phone(p.phonePose??p.gesture,t,p.zone==='yard',0,0,p.profile.appearance.phoneDisplay)
      }
      if(exchange)handoff.pose(exchange,{hasReceiver:true})
      if(preview?.palm){
        const limb=rig.limbs.find(l=>l.sign===preview.palm.sign)
        preview.palm.apply(limb)
        limb.elbow.userData.fitSleeve?.()
      }
      person.coat?.userData.fitTrim?.()
      person.shirt?.userData.fitTrim?.()
    })
    mount.update(node)
    if(!mount.root.visible)return node
    node.visible=false
    return mount.root
  }
  function portrait(photo,p){
    if(!mount)person.pose(p,0,0,false,0,0)
    const {root}=person
    const head=root.worldToLocal(rig.head.getWorldPosition(new T.Vector3()))
    return photo(root,head.y+38,415,.32)
  }
  return {show,hide,portrait}
}

export async function fitResident(scene,renderer,camera,id){
  const amber=new URLSearchParams(location.search).get('figures')!=='olive'
  const person=await residentModel(id,amber,true)
  await yieldToFrame()
  // Compile against actual room lights, never draw a resting pose over
  // the moving character while the neutral study or its maps are loading.
  await renderer.compileAsync?.(person.root,camera,scene)
  await uploadMaps(renderer,[person.root],new Set())
  return planResident(scene,person)
}
