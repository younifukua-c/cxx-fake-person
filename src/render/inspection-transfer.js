import {smooth} from '../core/gait.js'

const ease=(value,start,end)=>smooth(start,end,value)
const mix=(a,b,k)=>(1-k)*a+k*b

// The grip spans both palms. A small bag has a shorter leather bail and
// its flap faces away from the wearer, reversing its local X axis.
export function handlePoint(v,harness,side){
  return harness?v.set(36*side,232,-9):v.set(-31*side,103,0)
}
export const handleRadius=harness=>harness?7:5.5
export function palmGrip(target,side){
  return target.set(-side*18,-56,0)
}
export function fabricGrip(target,side){
  return target.set(-side*19,-63,-3)
}
export function holdingPoint(hand,side,target){
  return palmGrip(target,side).applyMatrix4(hand.matrixWorld)
}
export function gripWeight(u){
  return ease(u,.37,.565)*(1-ease(u,.833,.91))
}
export function curlGrip(limb,amount){
  const {sign,fingers,thumb}=limb
  for(const [i,finger] of fingers.entries()){
    const curl=finger.userData.curlHandle
    curl?.(amount)
    finger.rotation.z=mix(finger.rotation.z,curl?0:-sign*(1.02+.045*i),amount)
    finger.rotation.x=mix(finger.rotation.x,(i-1.5)*.04,amount)
  }
  if(!thumb)return
  thumb.rotation.x=mix(thumb.rotation.x,-.13,amount)
  thumb.rotation.z=mix(thumb.rotation.z,-sign*.67,amount)
}

// Both cameras use the same arms, palm and transfer clock. Never advance
// the actor's gait or input tracks while posing a second projection.
export function offerHand(limbs,{side,part,progress:u},atGrip){
  const bag=part==='pack'
  const giver=limbs.find(l=>l.sign===side)
  const {hand,arm,elbow}=giver
  const letGo=ease(u,.86,1)
  const reaching=ease(u,bag?.31:.48,bag?.575:.71)*(atGrip?1:1-letGo)
  const rest=atGrip&&letGo?[arm,elbow,hand].map(n=>n.quaternion.clone()):null
  if(bag){
    const slip=Math.sin(Math.PI*ease(u,.02,.45))
    for(const limb of limbs){
      limb.arm.rotation.x+=slip*.48
      limb.arm.rotation.z+=limb.sign*slip*.27
    }
  }
  arm.rotation.x=mix(arm.rotation.x,-.72,reaching)
  arm.rotation.z=mix(arm.rotation.z,side*.19,reaching)
  if(bag)arm.rotation.z+=side*.46*Math.sin(Math.PI*ease(u,.23,.64))
  elbow.rotation.x=mix(elbow.rotation.x,-.91,reaching)
  elbow.rotation.y=mix(elbow.rotation.y,-side*.27,reaching)
  hand.rotation.z=mix(hand.rotation.z,-side*.31,reaching)
  if(bag){
    // Roll the palm across the horizontal handle. The thumb opposes the
    // fingers, rather than leaving the hand edge-on to the webbing.
    const up=.12,forward=Math.sqrt(1-up*up)
    const basis=hand.matrix.clone().set(
      0,0,-side,0,side*forward,up,0,0,side*up,-forward,0,0,0,0,0,1)
    const parent=arm.quaternion.clone().multiply(elbow.quaternion)
    const wrist=hand.quaternion.clone().setFromRotationMatrix(basis)
    hand.quaternion.slerp(parent.invert().multiply(wrist),ease(u,.27,.53))
    curlGrip(giver,gripWeight(u))
  }
  else for(const finger of giver.fingers)finger.rotation.z=mix(finger.rotation.z,-side*.86,reaching)
  if(atGrip)atGrip(hand)
  if(rest)for(const [i,node] of [arm,elbow,hand].entries())node.quaternion.slerp(rest[i],letGo)
  // The hand-off runs after the usual pose. Bind the seam at the final
  // giving angle, including the interpolation back after letting go.
  elbow.userData?.fitSleeve?.()
  return hand
}

// The handle sits just below the palm. Clear the hip laterally before
// swinging forward. Both the pack and the satchel use spine coordinates.
export function swingPack(offset,grip,sign,harness,u,handle){
  const drop=ease(u,.24,.67),open=ease(u,.025,.47)
  offset.x=mix(offset.x,sign*(harness?332:245),ease(u,.25,.61))
  offset.x=mix(offset.x,grip.x-handle.x,ease(u,.81,1))
  offset.y=mix(offset.y-drop*118,grip.y-handle.y,ease(u,.3,.74))
  offset.z=mix(offset.z-open*101,grip.z-handle.z,ease(u,.53,.91))
}

// Work in the pack's rest frame. Seams stay sewn to the two anchor
// points. The free part clears the shoulder, then sags under the buckle.
export function foldHarness(point,u,load,carried){
  const {x,y,z}=point
  const loop=ease(z,-136,48)
  const drop=ease(u,.13,.72)
  const lift=Math.sin(Math.PI*ease(u,.01,.48))
  const side=Math.sign(x)
  carried.set(x-side*loop*25,y-loop*(145+.21*(y-158)),z-(z+135)*.35+loop*12)
    .applyMatrix4(load)
  point.x+=side*85*lift*loop
  point.y-=loop*45*lift
  point.lerp(carried,1-loop*(1-drop))
}
