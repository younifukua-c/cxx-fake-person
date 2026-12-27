import {smooth} from '../core/gait.js'
import {offerHand,swingPack,foldHarness,holdingPoint,handlePoint} from './inspection-transfer.js'
import {faceTransfer,receivePack} from './inspection-receive.js'

let inset

export function previewPose(person){
  if(inset?.person===person)return inset
}

export function previewPalm(person,palm,draw){
  if(!palm)return draw()
  const previous=inset,frame={person,palm}
  inset=frame
  try{return draw()}
  finally{inset=previous;frame.restore?.()}
}

// The guide draws synchronously using the ordinary cast. Keep overrides
// strictly inside this draw, including when the guide skips or aborts it.
export function previewHandoff(person,exchange,draw){
  if(!exchange?.progress||exchange.part!=='pack'&&!exchange.remove)return draw()
  const previous=inset
  const frame={person,exchange}
  inset=frame
  try{return draw()}
  finally{
    inset=previous
    frame.restore?.()
  }
}

// Each daily mesh keeps its rest vertices. The temporary geometry is
// reused at 15 Hz and never leaks a bent strap into normal play.
const slack=new WeakMap()
function foldStrap(node,pack,u){
  const original=node.geometry
  let bent=slack.get(original)
  if(!bent){bent=original.clone();slack.set(original,bent)}
  node.updateMatrix()
  const inverse=pack.matrix.clone().multiply(node.matrix).invert()
  const point=node.position.clone(),other=point.clone()
  const p=bent.attributes.position
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(original.attributes.position,i).applyMatrix4(node.matrix)
    foldHarness(point,u,pack.matrix,other)
    point.applyMatrix4(inverse)
    p.setXYZ(i,point.x,point.y,point.z)
  }
  p.needsUpdate=true
  bent.computeVertexNormals()
  bent.computeBoundingSphere()
  node.geometry=bent
}

function posePack({person,exchange,rig,receiver}){
  const pack=rig.spine.children.find(node=>node.userData.part==='pack')
  if(!pack?.visible)return
  const {side,progress}=exchange
  const {spine,limbs}=rig
  const paired=receiver&&exchange.part==='pack'
  if(progress===1&&!paired){
    inset.restore=()=>{pack.visible=true}
    pack.visible=false
    return
  }
  const actors=paired?[...limbs,...receiver.limbs]:limbs
  const bones=actors.flatMap(limb=>[limb.arm,limb.elbow,limb.hand,limb.thumb,...limb.fingers].filter(Boolean))
  if(paired)bones.push(spine,receiver.spine)
  const rotations=bones.map(node=>node.rotation.clone())
  const home=pack.position.clone(),rotation=pack.rotation.clone()
  // In the daily rig the roll and luggage are a group. The webbing and
  // buckles are direct meshes. The small satchel has no separate webbing.
  const harness=!!pack.userData.harness
  const straps=harness?pack.children.filter(node=>node.isMesh):[]
  const fit=straps.map(node=>node.geometry)
  inset.restore=()=>{
    pack.position.copy(home)
    pack.rotation.copy(rotation)
    bones.forEach((node,i)=>node.rotation.copy(rotations[i]))
    straps.forEach((node,i)=>{node.geometry=fit[i]})
    spine.updateWorldMatrix(true,true)
    if(paired)receiver.spine.updateWorldMatrix(true,true)
  }
  if(paired)faceTransfer(person,rig,receiver,exchange)
  const u=smooth(0,.65,progress)
  const position=pack.position
  const centre=harness&&pack.children[0].position
  const tilt=rotation.clone().set(.12*smooth(.24,.67,u),-side*.24*smooth(.65,.95,u),side*.14*smooth(.42,.79,u))
  pack.quaternion.premultiply(pack.quaternion.clone().setFromEuler(tilt))
  const handle=s=>handlePoint(home.clone(),harness,s).applyQuaternion(pack.quaternion)
  const grip=home.clone()
  offerHand(limbs,exchange,hand=>{
    hand.updateWorldMatrix(true,false)
    spine.worldToLocal(holdingPoint(hand,side,grip))
    if(paired)receivePack(person,rig,receiver,exchange,grip,handle(-side).sub(handle(side)))
  })
  if(centre)position.add(centre)
  swingPack(position,grip,side,harness,u,handle(side))
  if(centre)position.sub(centre.clone().applyQuaternion(pack.quaternion))
  pack.updateMatrix()
  for(const strap of straps)foldStrap(strap,pack,u)
}

export function posePreviewPack(person,rig){
  if(!inset||!rig)return
  if(inset.palm){
    if(person!==inset.person)return
    const limb=rig.limbs.find(l=>l.sign===inset.palm.sign)
    const joints=[limb.arm,limb.elbow,limb.hand],before=joints.map(j=>j.quaternion.clone())
    inset.restore=()=>joints.forEach((joint,i)=>joint.quaternion.copy(before[i]))
    inset.palm.apply(limb)
    return
  }
  if(person===inset.person)inset.rig=rig
  else if(person===inset.exchange.viewer)inset.receiver=rig
  else return
  if(!inset.rig)return
  // Drawing order varies with occlusion. Refit once if the receiving
  // skeleton entered the draw after the owner of the bag.
  inset.restore?.()
  inset.restore=null
  posePack(inset)
}
