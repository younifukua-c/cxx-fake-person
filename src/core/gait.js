import {advanceSeat} from './seat-actions.js'
import {skeleton} from './actor-spec.js'
import {outdoors} from './property-space.js'
import {depth} from './country-space.js'

// The drawing plane and the walking plane share X. Depth projects down the
// screen by the sine of the orthographic camera elevation.
const {sin,cos,hypot,atan2,abs}=Math
export {depth}
// The estate uses one orthographic world. Only the old painted stage
// needs a depth gradient. The old aisle layout also uses this projection.
export const stageHeight=p=>p.height+(Math.min(p.y,827)-627)*.104
export const height=p=>p.zone==='hall'||outdoors(p.zone)?p.height:stageHeight(p)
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
function spot(g,sign,ahead,spread,yaw=g.yaw){
  const dx=spread*sign*g.scale,dz=ahead*g.scale
  return {x:g.x+dx*sin(yaw)+dz*cos(yaw),y:g.y+depth*(dz*sin(yaw)-dx*cos(yaw)),yaw}
}
const rest=(g,sign)=>spot(g,sign,sign*32,g.style.stance)
function gap(a,b){return hypot(a.x-b.x,(a.y-b.y)/depth)}
function pose(p,ground){
  return {x:p.x,y:ground,yaw:p.heading,scale:actorScale(p)}
}
export function makeGait(p,ground){
  const style=p.style
  const g={...pose(p,ground),style,legs:[],moving:null,next:0,weight:0,roll:0,
    travel:0,cross:0,accel:0,velocity:0,run:0,turn:0,seat:p.seat?1:0,seatPhase:p.seat?1:0}
  for(const sign of [-1,1])g.legs.push({...rest(g,sign),sign,lift:0,tilt:0})
  return g
}

// Walk and run share the floor contacts. A runner pushes off before the
// opposite heel lands. The back foot then folds up and passes the knee.
export function advanceGait(p,ground,dt,remaining,stepSound){
  const g=p.gait
  const current=pose(p,ground)
  const distance=gap(current,g)/g.scale
  const turn=angle(current.yaw-g.yaw)
  Object.assign(g,current)
  const moving=p.walking&&p.speed>4
  const stride=g.style.length*p.actionStyle.stride
  const damping=1-Math.exp(-dt*11)
  const desired=limit(p.speed/(stride*g.scale*2.18))
  g.accel=blend(g.accel,desired-g.velocity,1-Math.exp(-dt*8))
  g.velocity=blend(g.velocity,desired,damping)
  // Ease out of the running pose before a tight turn or a traffic stop.
  const tired=p.fatigue||0
  const drive=p.running?smooth(95,255,p.speed)*(1-.48*tired):0
  g.run=blend(g.run??0,drive,damping)
  g.turn=blend(g.turn,Math.max(-1,Math.min(1,turn/(dt*4||1))),damping)
  // The passing direction is world-relative. Rotate it with the feet so
  // a person who pivots beside a neighbour keeps yielding the same way.
  const easeSide=1-Math.exp(-dt*(g.nearX||g.nearZ?24:10))
  g.spaceX=blend(g.spaceX??0,g.nearX||0,easeSide)
  g.spaceZ=blend(g.spaceZ??0,g.nearZ||0,easeSide)
  g.nearX=g.nearZ=0
  g.sideLoad=sin(g.yaw)*g.spaceX-cos(g.yaw)*g.spaceZ
  g.frontLoad=cos(g.yaw)*g.spaceX+sin(g.yaw)*g.spaceZ
  advanceSeat(p,dt)
  // Slow steps shorten and spend longer on both feet. Fatigue shortens the
  // stride further, with a small cadence change over the breathing cycle.
  const effort=smooth(.16,1,g.velocity)
  const length=stride*(.44+.56*g.velocity)*(1-tired*(.29+.035*sin(p.breathPhase||0))+.22*g.run)
  const pivot=smooth(.08,1,Math.max(abs(turn)/(5*dt||1),abs(g.turn)))
  const remainingYaw=angle(p.target-g.yaw)
  const stopping=!moving&&abs(remainingYaw)<.28
  const lead=stopping?remainingYaw:Math.max(-.44,Math.min(.44,remainingYaw))*pivot
  const restAt=sign=>spot(g,sign,sign*32,g.style.stance,stopping?p.target:g.yaw)
  const nextStep=()=>{
    if(moving||pivot>.45)return g.next
    let best=-1,error=28
    for(const [i,leg] of g.legs.entries()){
      if(leg.lift>0)return i
      const target=restAt(leg.sign)
      const drift=gap(leg,target)/g.scale+abs(angle(target.yaw-leg.yaw))*40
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
  g.flight=0
  let shift=0,up=0,exchange=0
  if(swing){
    const {i,from,closing,first}=swing
    const leg=g.legs[i]
    const stepSize=first?length*.62:length
    const cycle=(distance+abs(turn)*88)/stepSize
    // The feet continue to settle when a new click cancels the old path.
    const cadence=closing?4.5:moving?1.15:4
    swing.phase=Math.min(1,swing.phase+Math.max(cycle,dt*blend(cadence,8.6,pivot)))
    const t=swing.phase,s=ease(t)
    const reach=Math.min(length*(1.46-t-.065*g.run),remaining/g.scale)
    const distanceLeft=remaining/g.scale
    const width=blend(g.style.stance,45-14*g.run+12*tired,g.velocity*limit(distanceLeft/stride))
    const strideOut=moving&&!closing
    const aim=strideOut?spot(g,leg.sign,reach*(1-.54*pivot),width+45*pivot,g.yaw+lead):stopping?restAt(leg.sign):
      spot(g,leg.sign,leg.sign*32*(1-pivot),g.style.stance+36*pivot,g.yaw+lead)
    const power=limit(gap(from,aim)/(g.scale*stride*1.65))
    const run=closing?0:g.run*power
    // Load the opposite leg before lifting off. A turning or settling
    // foot stays mobile, and an airborne foot never snaps to the floor.
    const support=closing||from.lift>0?0:(.16-.08*effort)*(1-run)
    const swingTime=limit((t-support)/(1-support))
    const arc=sin(Math.PI*swingTime),wave=sin(2*Math.PI*swingTime)
    const pass=blend(ease(swingTime),ease(limit(swingTime/.94)),run)
    leg.x=blend(from.x,aim.x,pass)
    leg.y=blend(from.y,aim.y,pass)
    leg.yaw=from.yaw+angle(aim.yaw-from.yaw)*pass
    const trailing=g.legs[1-i]
    const push=moving?run*smooth(.67,.99,t):Math.max(0,trailing.lift/112-dt*7)
    // Recover the rear ankle once it loses contact. Integrate only the
    // new part of push-off, so this cannot move a planted foot backwards.
    const recover=Math.max(0,push-(swing.recovered||0))
    if(recover){
      const pull=recover*stepSize*.193*g.scale
      trailing.x+=pull*cos(g.yaw)
      trailing.y+=pull*sin(g.yaw)*depth
      swing.recovered=push
    }
    trailing.lift=push*112
    trailing.tilt=push*.8
    g.flight=run*sin(Math.PI*limit((t-.7)/.3))
    const fold=arc*(1+.36*cos(Math.PI*swingTime))
    const clearance=(23+power*48)*(.61+.39*effort)*(1-.58*tired)
    leg.lift=fold*blend(clearance+26*pivot,151,run)+from.lift*(1-s)
    const roll=(.26*wave+.085*arc)*power*(.51+.49*effort)*(1-.58*tired)
    leg.tilt=blend(roll,.35*wave,run)+from.tilt*(1-s)
    const phase=Math.PI*t
    shift=-leg.sign*sin(phase+.27)
    up=blend(sin(phase)**2,.5+.5*cos(2*phase+1.27),g.run)
    exchange=-leg.sign*cos(phase)*power
    if(t>=1){
      leg.lift=leg.tilt=0
      g.next=1-i;g.moving=null
      if(power>.34)stepSound?.(p,power)
    }
  }
  if(!swing)for(const leg of g.legs)leg.lift=leg.tilt=0
  g.planted=swing?0:(g.planted||0)+dt
  g.weight=blend(g.weight,shift,1-Math.exp(-dt*19))
  g.roll=blend(g.roll,up,damping)
  for(const leg of g.legs){
    const dx=(leg.x-g.x)/g.scale,dz=(leg.y-g.y)/(g.scale*depth)
    leg.side=sin(g.yaw)*dx-cos(g.yaw)*dz
    leg.forward=cos(g.yaw)*dx+sin(g.yaw)*dz
  }
  const opposite=(g.legs[1].forward-g.legs[0].forward)/stride
  // Keep the arm swing continuous through heel strike even when the
  // stride is shortened by braking or a change in direction.
  const counter=blend(Math.max(-1,Math.min(1,opposite)),exchange,.55)
  g.travel=blend(g.travel,counter*g.velocity,1-Math.exp(-dt*24))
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
