import {advanceSeat} from './seat-actions.js'
import {skeleton} from './actor-spec.js'
import {door,yardOrigin,outdoors} from './property-space.js'

// The drawing plane and the walking plane share X. Depth projects down the
// screen by the sine of the orthographic camera elevation.
const {sin,cos,hypot,atan2,abs}=Math
export const depth=2320/hypot(2320,4500)
// Preserve apparent height at the shared step, then ease back to the
// courtyard's depth gradient away from the porch.
export const height=p=>{
  const [x,y]=door.yard
  const near=outdoors(p.zone)?Math.max(0,1-Math.hypot(p.x-x,p.y-y)/490):0
  return p.height+(p.y+yardOrigin[1]*near-627)*.104
}
export const actorScale=p=>height(p)/skeleton.units
export const angle=a=>atan2(sin(a),cos(a))
const limit=x=>Math.max(0,Math.min(1,x))
const ease=x=>x*x*(3-2*x)
export const smooth=(a,b,v)=>ease(limit((v-a)/(b-a)))
export function settled(p){
  return !p.walking&&!p.gait?.moving&&p.gait?.planted>.075&&Math.abs(angle(p.heading-p.target))<.07
}
const blend=(a,b,k)=>a+(b-a)*k

// Length is heel-to-heel in rig coordinates. Tempo changes with the weight
// of a bowl, but the listener and the player use identical contact rules.
function spot(g,sign,ahead,spread){
  const dx=spread*sign*g.scale,dz=ahead*g.scale
  return {x:g.x+dx*sin(g.yaw)+dz*cos(g.yaw),y:g.y+depth*(dz*sin(g.yaw)-dx*cos(g.yaw)),yaw:g.yaw}
}
const rest=(g,sign)=>spot(g,sign,sign*32,g.style.stance)
function gap(a,b){return hypot(a.x-b.x,(a.y-b.y)/depth)}
function pose(p,ground){
  return {x:p.x,y:ground,yaw:p.heading,scale:actorScale(p)}
}
export function makeGait(p,ground){
  const style=p.style
  const g={...pose(p,ground),style,legs:[],moving:null,next:0,weight:0,roll:0,
    travel:0,cross:0,accel:0,velocity:0,turn:0,seat:p.seat?1:0,seatPhase:p.seat?1:0}
  for(const sign of [-1,1])g.legs.push({...rest(g,sign),sign,lift:0,tilt:0})
  return g
}

// A planted foot is stored in floor coordinates. Only the airborne foot may
// move. A short closing step returns the body to balance after a stop or turn.
export function advanceGait(p,ground,dt,remaining,stepSound){
  const g=p.gait
  const current=pose(p,ground)
  const distance=gap(current,g)/g.scale
  const turn=angle(current.yaw-g.yaw)
  Object.assign(g,current)
  const moving=p.walking&&p.speed>4
  const stride=g.style.length*p.actionStyle.stride
  const damping=1-Math.exp(-dt*11)
  const desired=limit(p.speed/(stride*g.scale*1.5))
  g.accel=blend(g.accel,desired-g.velocity,1-Math.exp(-dt*8))
  g.velocity=blend(g.velocity,desired,damping)
  g.turn=blend(g.turn,Math.max(-1,Math.min(1,turn/(dt*4||1))),damping)
  advanceSeat(p,dt)
  const length=stride*(.46+.54*g.velocity)
  const nextStep=()=>{
    if(moving)return g.next
    let best=-1,error=28
    for(const [i,leg] of g.legs.entries()){
      const drift=gap(leg,rest(g,leg.sign))/g.scale+abs(angle(g.yaw-leg.yaw))*40
      if(drift>error){error=drift;best=i}
    }
    return best
  }
  if(!g.moving){
    const i=nextStep()
    if(i>=0){
      const leg=g.legs[i]
      const first=moving&&g.velocity<.34
      g.moving={i,from:{...leg},phase:0,first,closing:!moving}
    }
  }
  const swing=g.moving
  let shift=0,up=0
  if(swing){
    const {i,from,closing,first}=swing
    const leg=g.legs[i]
    const stepSize=first?length*.62:length
    const cycle=(distance+abs(turn)*88)/stepSize
    // The feet continue to settle when a new click cancels the old path.
    swing.phase=Math.min(1,swing.phase+Math.max(cycle,dt*(closing?4.5:moving?1.15:4)))
    const t=swing.phase,s=ease(t)
    const reach=Math.min(length*(1.48-t),remaining/g.scale)
    const distanceLeft=remaining/g.scale
    const width=blend(g.style.stance,45,g.velocity*limit(distanceLeft/stride))
    const aim=moving&&!closing?spot(g,leg.sign,reach,width):rest(g,leg.sign)
    const arc=sin(Math.PI*t)
    const power=limit(gap(from,aim)/(g.scale*stride*1.65))
    // The push-off comes early. The heel then lands before the toe.
    leg.x=blend(from.x,aim.x,s)
    leg.y=blend(from.y,aim.y,s)
    leg.yaw=from.yaw+angle(aim.yaw-from.yaw)*s
    leg.lift=arc*(27+power*55)*(1+.38*cos(Math.PI*t))
    leg.tilt=(.32*sin(t*2*Math.PI)+.12*arc)*power
    shift=-leg.sign*arc
    up=arc*arc
    if(t>=1){
      leg.lift=leg.tilt=0
      g.next=1-i;g.moving=null
      if(power>.34)stepSound?.(p,power)
    }
  }
  g.planted=swing?0:(g.planted||0)+dt
  g.weight=blend(g.weight,shift,1-Math.exp(-dt*19))
  g.roll=blend(g.roll,up,damping)
  for(const leg of g.legs){
    const dx=(leg.x-g.x)/g.scale,dz=(leg.y-g.y)/(g.scale*depth)
    leg.side=sin(g.yaw)*dx-cos(g.yaw)*dz
    leg.forward=cos(g.yaw)*dx+sin(g.yaw)*dz
  }
  const opposite=(g.legs[1].forward-g.legs[0].forward)/stride
  g.travel=blend(g.travel,Math.max(-1,Math.min(1,opposite))*g.velocity,1-Math.exp(-dt*24))
  g.cross=blend(g.cross,g.travel,damping)
}

// The heel rolls onto the toe and the knee flexes to keep the support leg
// within reach. Solve in the character's local frame, including lateral sway.
export function solveLeg(leg,hipX,hipHeight,hipYaw,upper=skeleton.thigh,lower=skeleton.shin){
  if(!Number.isFinite(upper+lower)||Math.min(upper,lower)<=0)throw Error('腿部骨段长度无效')
  const x=leg.side*cos(hipYaw)-leg.forward*sin(hipYaw)-hipX
  const z=leg.forward*cos(hipYaw)+leg.side*sin(hipYaw)
  const drop=hipHeight-skeleton.ankleHeight-leg.lift
  const down=hypot(drop,x)
  // Two unequal bones. Keep a little flex at full extension to avoid a knee flip.
  const d=Math.max(abs(upper-lower),Math.min((upper+lower)*.99998,hypot(z,down)))
  const cosine=(d*d-upper*upper-lower*lower)/(2*upper*lower)
  const knee=Math.acos(Math.max(-1,Math.min(1,cosine)))
  const bend=atan2(lower*sin(knee),upper+lower*cos(knee))
  return {thigh:-atan2(z,down)-bend,knee,side:atan2(x,drop)}
}
