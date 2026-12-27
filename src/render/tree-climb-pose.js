import {Vector3} from '/three/three.module.js'
import {actorScale,solveLeg,smooth} from '../core/gait.js'
import {reach,socket} from './arm-reach.js'
import {stemAt} from './climb-surface.js'

const mix=(a,b,t)=>a+(b-a)*t

// Move the foot opposite the reaching hand. The beat advances by distance,
// so releasing the controls plants both feet instead of marching in place.
function braceFoot(limb,pelvis,scale,step,weight,bark){
  const {sign,thigh,shin,boot}=limb
  const side=bark.side+sign*Math.min(13,bark.r*.76)
  const foot={side:side/scale,forward:(bark.forward-bark.r-27-4*step)/scale-pelvis.position.z,lift:(25+step*16)/scale}
  const leg=solveLeg(foot,pelvis.position.x+thigh.position.x,pelvis.position.y+thigh.position.y,
    pelvis.rotation.y,-shin.position.y*thigh.scale.y,-boot.position.y*thigh.scale.y*shin.scale.y)
  thigh.rotation.x=mix(thigh.rotation.x,leg.thigh,weight)
  thigh.rotation.z=mix(thigh.rotation.z,leg.side,weight)
  shin.rotation.x=mix(shin.rotation.x,leg.knee,weight)
  boot.rotation.x=mix(boot.rotation.x,.2-leg.thigh-leg.knee,weight)
  boot.rotation.z=-thigh.rotation.z
}

export function climbPose({root,spine,head,pelvis,limbs},p,c){
  const scale=actorScale(p)
  const hold=smooth(0,1,c.contact)
  const press=hold*smooth(0,39,c.lift)
  const beat=Math.sin(c.stride*Math.PI/48+.47)
  const impact=c.landing?Math.sin(Math.PI*c.landing/.34):0
  const body=stemAt(c,p,p.height*.68)
  pelvis.position.x+=(body.side+beat*5)*press/scale
  pelvis.position.z+=(body.forward-body.r-45)*press/scale
  pelvis.position.y-=impact*26/scale
  spine.rotation.x=mix(spine.rotation.x,.105+.033*c.load,hold)+.22*impact
  head.rotation.x=mix(head.rotation.x,-.29-.11*c.up,hold)
  for(const limb of limbs){
    const step=beat*limb.sign
    braceFoot(limb,pelvis,scale,step,press,stemAt(c,p,42+16*step))
  }

  // Solve in the unscaled skeleton. Lateral clearance is measured on the
  // circular section of the stem, not on a flat plane crossing the bark.
  const width=root.scale.x
  root.scale.x=1
  root.updateWorldMatrix(true,true)
  for(const limb of limbs){
    const {sign,hand,arm}=limb
    const height=p.height*.89-19*beat*sign
    const {r,side,forward}=stemAt(c,p,height)
    const x=sign*Math.min(r*.76,22)
    const z=forward-Math.sqrt(r*r-x*x)-3
    const goal=root.localToWorld(new Vector3((side+x)/width,height,z).divideScalar(scale))
    reach(limb,socket(hand).lerp(goal,hold))
    limb.relaxHand?.(.39*hold)
    if(c.fellFrom)arm.rotation.z+=sign*(1-hold)*.75*(c.landing?smooth(0,.34,c.landing):1)
  }
  root.scale.x=width
  root.updateWorldMatrix(true,true)
}
