import {Vector3,Quaternion} from '/three/three.module.js'
import {actorScale} from '../core/gait.js'
import {grip} from './actor-contacts.js'
import {origin,reach,shaftFrame} from './arm-reach.js'
import {gripLoop} from './inspection-motion-hands.js'
import {splitPose} from './woodlot-motion.js'
import {fishingPose} from './fishing-motion.js'

const up=new Vector3(0,1,0)

// The cleaning solver attaches its tool beside the rig, in estate axes.
// A fitted body gets its yaw on the outer mount. Undo it on the tool too.
function cleaner(rig,state,mounted){
  const tool=rig.cleaners?.[state.tool]
  if(!tool?.group.visible||state.pickup&&state.bend)return
  const {group,shaft}=tool
  const point=group.position.clone().addScaledVector(up,shaft.position.y*group.scale.y)
  const axis=up.clone().applyQuaternion(shaft.quaternion)
  if(mounted){
    group.rotation.y=-rig.root.rotation.y
    group.position.applyQuaternion(group.quaternion)
  }
  return {point,axis,radius:2.06}
}

const cleaning=p=>p.active?.started&&p.active.floorTool||p.housework

export function longHandle(p){
  if(cleaning(p)?.tool)return 'clean'
  const job=p.active?.started&&p.active.chore
  if(job==='split')return 'split'
  if(!p.fishing?.craft&&job!=='draw'&&(p.fishing?.tool||job==='spear'&&p.active.hit))return 'spear'
}

function shaft(rig,p,mounted){
  const kind=longHandle(p)
  if(!kind)return
  if(kind==='clean')return cleaner(rig,cleaning(p),mounted)
  const pose=kind==='split'?splitPose(p,p.phase/p.active.duration):fishingPose(p)
  if(!pose)return
  const point=new Vector3(...pose.right).divideScalar(pose.scale)
  const radius=pose.chore==='split'?2.75:pose.tool==='spear'?3.2:4.25
  return {point,axis:new Vector3(...pose.axis),radius}
}

// The upper palm bridges the wrist to the wrapped fingers. Keep that
// transition outside the wood even where the original scan was almost flat.
function heel(mesh,pad,radius,sign){
  const {geometry}=mesh,{position}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)-pad.x,y=position.getY(i)-pad.y
    const d=Math.hypot(x,y)
    if(d>=radius)continue
    const nx=d>1e-6?x/d:sign,ny=d>1e-6?y/d:0
    position.setXY(i,pad.x+nx*radius,pad.y+ny*radius)
  }
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
}

// At the top of the swing a short arm can run out of reach. Slide along
// the handle into the reachable sphere before solving the two arm bones.
function slide({arm,elbow,hand},wrist,axis){
  const shoulder=origin(arm),joint=origin(elbow)
  const reach=shoulder.distanceTo(joint)+joint.distanceTo(origin(hand))-3
  const offset=wrist.clone().sub(shoulder)
  const axial=offset.dot(axis)
  const limit=Math.sqrt(Math.max(0,reach*reach-offset.lengthSq()+axial*axial))
  if(Math.abs(axial)>limit)wrist.addScaledVector(axis,Math.sign(axial)*limit-axial)
}

function fittedGrip(limb){
  const {hand,sign,elbow}=limb
  const pad=new Vector3(-sign*grip[0],grip[1],grip[2])
  let binding
  function release(){
    binding?.restore()
    binding=null
  }
  function fit(point,axis,radius){
    let scan
    hand.traverseVisible(node=>{if(node.geometry?.attributes.tendon)scan=node})
    if(!scan){release();return}
    // Retain the solved palm's position along the shaft. A steep axe lift
    // needs the actual shaft direction, not its projection onto the wrist.
    hand.updateWorldMatrix(true,false)
    const along=pad.clone().applyMatrix4(hand.matrixWorld).sub(point).dot(axis)
    const target=point.clone().addScaledVector(axis,along)
    const rotation=shaftFrame(elbow,target,axis,true)
    const wrist=target.sub(pad.clone().multiply(hand.scale).applyQuaternion(rotation))
    slide(limb,wrist,axis)
    reach(limb,wrist,origin)
    hand.quaternion.copy(elbow.getWorldQuaternion(new Quaternion())).invert().multiply(rotation)
    hand.updateWorldMatrix(false,true)
    const size=radius/hand.scale.x
    if(scan===binding?.mesh&&size===binding.radius)return
    release()
    const restore=gripLoop(limb,pad,new Vector3(0,0,1),1,size)
    heel(scan,pad,size+.5,sign)
    binding={mesh:scan,radius:size,restore}
  }
  return {fit,release}
}

export function inspectionToolGrip(rig,{mounted=true}={}){
  const hands=rig.limbs.map(fittedGrip)
  function reset(){for(const hand of hands)hand.release()}
  function prepare(p,occupied){
    const tool=shaft(rig,p,mounted)
    if(!tool||occupied||!rig.limbs.every(({fingers,sign})=>
      fingers.length&&fingers.every(f=>-sign*f.rotation.z>1))){
      reset()
      return
    }
    rig.releasePalmGrip?.()
    const basis=rig.root.parent.matrixWorld
    tool.point.applyMatrix4(basis)
    tool.axis.transformDirection(basis)
    tool.radius/=actorScale(p)
    return tool
  }
  function fit(tool){
    for(const hand of hands)hand.fit(tool.point,tool.axis,tool.radius)
  }
  return {prepare,fit,reset}
}
