import * as T from '/three/three.module.js'
import {offerPose,phoneAction} from '../core/phone-actions.js'
import {handIndex,skeleton} from '../core/actor-spec.js'
import {lookDown} from './inspection-posture.js'
import {hipPocket} from './inspection-coat.js'

// Tilt the long edge across the palm so the last three fingers wrap
// the far edge, leaving the thumb free to brace the near bezel.
export function mountPhone(prop,sign){
  prop.userData.part='phone'
  // The wrist sits below and behind the handset. The metacarpals lean
  // into it rather than lying parallel to the glass.
  const distal=new T.Vector3(.47*sign,.665,.58).normalize()
  const dorsal=new T.Vector3(.31,.47*sign,-.82*sign)
  const radial=distal.clone().cross(dorsal).normalize()
  dorsal.crossVectors(radial,distal)
  prop.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(dorsal,distal.negate(),radial)).invert()
  prop.position.set(34*sign,46,55).applyQuaternion(prop.quaternion)
  return prop
}
// Time, upper arm, screen and wrist angles in YXZ order. The phone rests
// diagonally in the hip pocket with the glass towards the body. Reach past
// the edge, dip into the pocket, close, clear the flap, then read and turn.
// Two identical contact poses keep the device still while the fingers close.
const pocket=[.678,-.143,.551, .382,-1.811,-1.692, -.005,.23,.007]
const poses=[
  [.40, 1.012,-.101,.871, .258,-1.833,-1.551, -.018,.229,-.011],
  [.48, .849,-.138,.713, .295,-1.816,-1.638, -.002,.23,-.001],
  [.62,...pocket],
  [.76,...pocket],
  [.93, .849,-.138,.713, .295,-1.816,-1.638, -.002,.23,-.001],
  [1.04, 1.012,-.101,.871, .258,-1.833,-1.551, -.018,.229,-.011],
  [1.14, .832,-.063,.915, .149,-1.656,-1.485, .005,.228,-.045],
  [1.25, .398,-.102,.89, -.109,-1.625,-1.458, .035,.229,-.049],
  [1.5, -.075,-.1,.426, -.80,-1.975,-1.02, .024,.218,-.09],
  [1.74, -.185,-.14,.245, -.895,-2.211,-.58, .012,.245,-.105],
  [1.93, -.204,-.134,.213, -.861,-2.137,-.492, -.031,.238,-.09],
  [2.28, -.302,-.103,.121, -.506,-1.43,-.218, .057,.193,.005],
  [2.65, -.408,-.128,.062, -.205,-.43,.077, .122,.11,.091],
  [offerPose, -.496,-.148,.013, -.141,-.153,.146, .15,.076,.11]
]
function samplePose(t,out){
  let j=1
  while(j<poses.length-1&&poses[j][0]<t)j++
  const a=poses[j-1],b=poses[j],prev=poses[j-2]||a,next=poses[j+1]||b
  const u=T.MathUtils.clamp((t-a[0])/(b[0]-a[0]),0,1),v=1-u
  for(let i=1;i<a.length;i++){
    const d=b[i]-a[i]
    // Monotone tangents prevent overshooting into the coat during the hold.
    const before=a[i]-prev[i],after=next[i]-b[i]
    const m=before*d>0?2*before*d/(before+d):0
    const n=after*d>0?2*after*d/(after+d):0
    out[i]=a[i]+u*u*(3-2*u)*d+u*v*(v*m-u*n)
  }
}

export function phoneMotion({limbs,neck,coat,glanceDown},side,makePhone){
  const {arm,elbow,hand,sign}=limbs[handIndex(side)]
  const shoulder=new T.Quaternion(),forearm=new T.Quaternion(),wrist=new T.Quaternion()
  const grip=new T.Quaternion(),opposite=new T.Quaternion(),mirror=new T.Quaternion()
  const euler=new T.Euler(),inverse=new T.Quaternion(),a=new Float64Array(10)
  const ease=T.MathUtils.smoothstep
  const aim=new T.Quaternion()
  const axis=hand.position.clone().normalize()
  const sequence=phoneAction()
  let prop,openPocket,previous,gaze=0,headTurn=0,reachTurn=0
  function orient(rotation,x,y,z){
    return rotation.setFromEuler(euler.set(x,y*sign,z*sign,'YXZ'))
  }
  function animate(gesture,t,counter,eyeDelta=0,viewerYaw=0,display){
    const delta=Math.min(.12,Math.max(0,t-(previous??t)))
    previous=t
    // Eyes lead, then the head, then the arm. Once the observer walks
    // behind the guest, release the turn rather than following through 180°.
    const target=T.MathUtils.clamp(viewerYaw,-1,1)*(1-ease(Math.abs(viewerYaw),1.45,2.65))
    gaze=T.MathUtils.damp(gaze,target,13,delta)
    headTurn=T.MathUtils.damp(headTurn,gaze,6,delta)
    reachTurn=T.MathUtils.damp(reachTurn,headTurn,4.8,delta)
    // The game supplies one shared frame. Standalone rig studies can
    // also drive the same action directly with a gesture name.
    const action=gesture?.phase?gesture:sequence.advance(delta,gesture)
    const amount=action.pose
    animate.phase=action.phase
    if(!amount){
      neck.rotation.y+=.28*headTurn
      if(prop){
        prop.visible=false
        openPocket?.(0)
        hand.userData.holdPhone?.(prop,0)
      }
      return
    }
    if(!prop){
      const device=makePhone(hand,sign)
      if(device?.parent!==hand)throw Error(side+' · 手机没有绑定到持握手')
      prop=device
      if(coat)openPocket=hipPocket(coat,sign)
      grip.copy(prop.quaternion).invert()
      // Mirror across the bezel in device space and across the thumb in
      // wrist space. Their product is a proper rotation. Keep lettering,
      // camera, cracks and keys on the very same side of the phone.
      const basis=new T.Matrix4().makeRotationFromQuaternion(grip)
      opposite.setFromRotationMatrix(basis.premultiply(new T.Matrix4().makeScale(-1,1,1))
        .multiply(new T.Matrix4().makeScale(1,1,-1)))
    }
    const swapped=hand.scale.z<0
    prop.scale.x=swapped?-1:1
    prop.visible=amount>.76
    prop.userData.display?.(action,display)
    openPocket?.(ease(amount,.28,.43)*(1-ease(amount,1.02,1.22)))
    // Advance and reverse along a single timeline so letting go of the
    // phone halfway through a gesture never snaps the hand back to rest.
    samplePose(amount,a)
    const reach=ease(amount,0,.4),lift=ease(amount,.76,1.74)
    const turn=ease(amount,1.93,2.69),offer=ease(amount,2.23,offerPose)
    const check=ease(amount,0,.55)*(1-ease(amount,1.88,2.7))
    const wave=Math.sin(1.9*t)*lift
    const height=T.MathUtils.clamp(eyeDelta/skeleton.units,-.21,.21)
    // Lead the nod with the eyes. The spine takes part of the bend,
    // carrying the lapels and arm roots with it as the hand descends.
    const focus=ease(amount,0,.21)*(1-ease(amount,1.92,2.43))
    const nod=ease(amount,.07,.69)*(1-ease(amount,1.92,2.83))
    const lean=ease(amount,.12,.78)*(1-ease(amount,1.14,2.28))
    lookDown(neck,glanceDown,sign,focus,nod,lean,check,lift,gaze*.74*turn)
    const extend=counter?offer:0,near=offer-extend
    const follow=reachTurn*offer
    const centre=swapped?0:sign*offer
    arm.parent.rotation.y+=.195*follow+.055*centre-sign*(.23*offer+.126*extend)
    arm.parent.rotation.x+=.055*extend
    neck.rotation.y+=headTurn*.28*(1-nod)+sign*.087*turn
    neck.rotation.y=T.MathUtils.lerp(neck.rotation.y,.51*headTurn-arm.parent.rotation.y,offer)
    neck.rotation.x=T.MathUtils.lerp(neck.rotation.x,.04+.012*wave-height-arm.parent.rotation.x,offer)
    orient(shoulder,a[1]-height*offer+.235*near+.008*wave,a[2],a[3]+.052*near)
    orient(wrist,a[7],a[8],a[9])
    const tilt=a[4]-height*offer+.013*wave+.024*action.press-.035*sign*(centre+follow)
    const level=swapped?0:.052*offer+.02*sign*follow
    orient(forearm,tilt,a[5]-.13*near,a[6]+.01*wave-level).multiply(grip)
    if(swapped){
      // Share the same reach. After clearing the pocket the opposite hand
      // rolls outwards so the screen, including its asymmetric cracks, is upright.
      const roll=ease(amount,1.93,2.74)
      // Keep the starting basis fixed throughout this roll. Interpolating
      // two moving bases can switch arcs when they pass 180 degrees.
      if(roll)orient(forearm,-.861,-2.137,-.492).multiply(grip)
      orient(mirror,tilt,.12,a[6]*-.25).multiply(opposite)
      forearm.slerp(mirror,roll)
      orient(shoulder,a[1]-height*offer+.31*near+.008*wave,a[2],a[3]+.1*near+.43*roll)
      orient(wrist,a[7],a[8],a[9]*(1-2*roll))
    }
    // Turn the phone with the forearm. The fingers remain in the same
    // local grip, even when the camera crosses the subject's centre line.
    forearm.premultiply(aim.setFromEuler(euler.set(0,.21*follow+.105*centre,0)))
    // Derive the elbow from the upper arm and the desired palm basis.
    // This leaves the small wrist flex independent of pronation.
    forearm.multiply(inverse.copy(wrist).invert())
    // Rotate around the elbow-to-wrist axis to face the glass toward the
    // onlooker without bending the wrist or swinging the hand out further.
    if(!swapped)forearm.multiply(aim.setFromAxisAngle(axis,.20*centre+.22*follow))
    forearm.premultiply(inverse.copy(shoulder).invert())
    arm.quaternion.slerp(shoulder,reach)
    elbow.quaternion.slerp(forearm,ease(amount,.035,.4))
    hand.quaternion.slerp(wrist,ease(amount,.09,.4))
    hand.userData.holdPhone?.(prop,ease(amount,.52,.76),action)
    if(prop.visible)prop.userData.expose?.()
  }
  animate.presented=()=>animate.phase==='present'?prop:null
  animate.reset=()=>{
    sequence.reset()
    animate.phase='rest'
    previous=undefined;gaze=headTurn=reachTurn=0
    openPocket?.(0)
    if(prop){prop.visible=false;hand.userData.holdPhone?.(prop,0)}
  }
  return animate
}
