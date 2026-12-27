import {Group,MathUtils,Vector3} from '/three/three.module.js'
import {cachedHandAssets,handControls} from '/studio/hands.js'
import {appearance} from '/studio/identity.js'
import {initial} from '/studio/schema.js'
import {gripLoop,inspectionGrips} from './inspection-motion-hands.js'
import {inspectionToolGrip,longHandle} from './inspection-tool-grip.js'
import {handleSocket} from './house-reach.js'
import {grip} from './actor-contacts.js'

import {wristSeam} from './wrist-seam.js'
import {exposedWrist,forearmSkin} from './plan-forearm.js'

// A separate layer keeps kitchen tools, the phone and the mitten on the
// original joint. Never let the studio hide them when it replaces a palm.
function fittedHand(limb,parts,assets){
  const {hand,sign,fingers}=limb
  const palm=new Group()
  const controls=handControls({hand:palm,sign,fingers},assets)
  const seams=new WeakMap()
  const shaftContact=new Vector3(-sign*grip[0],grip[1],grip[2])
  const across=new Vector3(0,0,1)
  let device,amount=0,touch,release,shaft,stem=false
  function loosen(){
    release?.()
    release=shaft=null
  }
  function mount(){
    const previous=hand.userData.holdPhone
    hand.userData.holdPhone=(prop,weight,action)=>{
      previous?.(prop,weight,action)
      device=prop;amount=weight;touch=action
    }
    hand.add(palm)
    forearmSkin(parts.lower,limb,palm.children[0])
  }
  function pose(p,solved){
    palm.visible=p.heatGear!=='amber'&&p.heatGear!=='blue'
    parts.palm.visible=parts.thumb.visible=false
    palm.userData.crookedThumb=!!p.effect?.crookedThumb
    palm.userData.fabricGrip=hand.userData.fabricGrip||0
    controls.pose()
    // Untracked handles, including the pail, retain a simple wrist grip.
    const held=!solved&&palm.visible&&!amount&&fingers.every(f=>-sign*f.rotation.z>1)
    const next=held&&palm.children.find(m=>m.visible)
    const bundle=!!(next&&sign<0&&p.heldPlant&&p.heldPlant.kind!=='fruit')
    if(release&&(!shaft||shaft!==next||stem!==bundle))loosen()
    shaft=next
    stem=bundle
    if(device){
      // The phone solver reads the wrist rotation. The actual scan layer
      // inherits it already, so restore its identity before drawing.
      palm.quaternion.copy(hand.quaternion)
      palm.scale.z=Math.sign(hand.scale.z)
      palm.userData.holdPhone(device,amount,touch)
      palm.quaternion.identity()
      palm.scale.z=1
      if(!amount)device=null
      amount=0;touch=null
    }
  }
  function finish(fixture){
    if(!palm.visible)return
    if(shaft){
      release??=gripLoop(limb,shaftContact,across,1,stem?6:8,stem)
    }else if(fixture?.moving&&fixture.hold&&sign<0){
      const closing=fixture.hold*(1-MathUtils.smoothstep(fixture.elapsed,.08,.33))
      hand.updateWorldMatrix(true,false)
      const centre=hand.worldToLocal(handleSocket(hand))
      release=gripLoop(limb,centre,across,closing,8)
    }
    fitWrist()
  }
  function fitWrist(){
    if(!palm.visible)return
    const mesh=palm.children.find(m=>m.visible)
    if(!mesh)return
    if(!seams.has(mesh))seams.set(mesh,wristSeam(mesh,limb,exposedWrist(mesh)))
    seams.get(mesh)()
  }
  return {palm,mount,pose,finish,fitWrist,loosen,set:controls.set}
}

export async function playerHands(rig,hands,options){
  return bindPlayerHands(rig,hands,await cachedHandAssets(),options)
}

export function bindPlayerHands(rig,hands,assets,{inspection=false}={}){
  const skins=rig.limbs.map((limb,i)=>fittedHand(limb,hands[i],assets))
  const grips=inspectionGrips(rig,skins)
  // In a separate examination inspectionMotion has already solved both
  // wrists. Only the live keeper's rig still needs the shared shaft pass.
  const tools=inspection?null:inspectionToolGrip(rig,{mounted:false})
  // Short props use the keeper's separate palm layer. Let the earlier
  // inspection pass release them before it binds a new two-handed tool.
  if(inspection)rig.releasePalmGrip=()=>{
    grips.reset()
    for(const skin of skins)skin.loosen()
  }
  let fitted=false
  function pose(p){
    if(!fitted){
      const identity=p.profile?.identity
      const data=initial(identity?.name||rig.model)
      if(identity?.age)data.values.years=identity.age
      const values=appearance(data)
      for(const skin of skins)skin.set(values,data.parts)
      for(const skin of skins)skin.mount()
      fitted=true
    }
    const held=rig.knife.visible||rig.ladle.visible||rig.bowl.visible||rig.rifle.visible||rig.cupPose
    const tool=tools?.prepare(p,held||p.phonePose||p.transfer||p.houseCarry)
    const solved=tool||inspection&&longHandle(p)
    // The mug also closes every right finger. Its curved handle already
    // has its own grip and must not get a second, cylindrical bend.
    skins[0].pose(p,solved||held)
    skins[1].pose(p,solved||rig.rifle.visible)
    grips.fit()
    if(tool)tools.fit(tool)
    for(const skin of skins)skin.finish(rig.returnGrip)
  }
  // Presenting a palm may turn the wrist again after prop alignment.
  // Rejoin only the open cuff edge, leaving the selected grip untouched.
  pose.fitWrist=()=>{if(fitted)for(const skin of skins)skin.fitWrist()}
  return pose
}
