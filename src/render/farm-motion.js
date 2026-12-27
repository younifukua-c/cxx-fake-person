import * as T from '/three/three.module.js'
import {smooth,depth,actorScale} from '../core/gait.js'
import {feet} from '../core/walk-plane.js'
import {ladderProgress} from '../core/barn-ladder.js'
import {hayloft,hayRacks,barnLocal} from '../core/barn-space.js'
import {hayBarn} from '../core/estate-layout.js'
import {feedPickupPhase} from '../core/livestock.js'
import {doorHeight,doorHandle} from '../core/door-space.js'
import {reach,socket} from './arm-reach.js'
import {heldFeed,bundleScale} from './feed-portions.js'
import {throwStroke} from './throw-pose.js'

const loads={straw:'hay',grain:'grain'}
const returning=id=>id==='returnHay'||id==='returnGrain'
const offering=id=>id==='feed'||id==='scatter'
const scoop=t=>smooth(.02,feedPickupPhase,t)*(1-smooth(.56,.98,t))
const lower=t=>smooth(.08,.94,t)
export function farmBend(p,t){
  const id=p.active?.chore
  // Reach the last bundle with bent knees. A higher stack moves the
  // contact up towards the chest, even for the same person and rack.
  if((id==='straw'||id==='returnHay')&&p.active.rackHeight!=null){
    const bend=T.MathUtils.clamp(1.57-2.4*p.active.rackHeight/p.height,.12,.76)
    return bend*(id==='straw'?scoop(t):lower(t))
  }
  if(loads[id])return scoop(t)*.39
  if(returning(id))return .39*lower(t)
  if(offering(id))return .23*smooth(.1,.84,t)
  if(id==='wood'||id==='eggs')return .64*scoop(t)
  return 0
}

function grip(limb,point,amount){
  if(!amount)return
  const palm=socket(limb.hand)
  reach(limb,palm.lerp(point,amount))
  limb.relaxHand?.(amount*.55)
  for(const finger of limb.fingers)finger.rotation.z-=limb.sign*amount*.37
}
function handle({root,spine,limbs},p,{progress:t,target:[x,y],height}){
  const strength=smooth(.01,.2,t)*(1-smooth(.75,1,t))
  const target=new T.Vector3(x-p.x,height,(y-feet(p))/depth).divideScalar(actorScale(p))
  const left=target.x*Math.sin(p.heading)-target.z*Math.cos(p.heading)>0
  spine.rotation.y+=(left?.17:-.17)*strength
  root.updateWorldMatrix(true,true)
  grip(limbs[left?1:0],root.parent.localToWorld(target),strength)
}

// Use the same reversible rung clock as the root motion. Opposite arm and
// knee lead, with the planted hand staying on its rung through the lift.
function ladder({root,head,spine,limbs},p){
  const t=ladderProgress(p)
  const k=smooth(0,.085,t)*(1-smooth(.89,1,t))
  const n=smooth(.07,.89,t)*hayloft.rungs
  const step=Math.floor(n)+smooth(0,1,n%1)
  const pitch=hayloft.height/hayloft.rungs/actorScale(p)
  const side=Math.cos(Math.PI*step)
  spine.rotation.x+=.12*k
  spine.rotation.z+=.059*side*k
  head.rotation.x-=.32*k
  root.updateWorldMatrix(true,true)
  for(const limb of limbs){
    const {thigh,shin,boot,sign}=limb
    const u=(step+(sign>0?1:0))%2
    const lift=u<1?1-u:smooth(1,2,u)
    const swing=Math.max(0,Math.sin(Math.PI*(u-1)))
    thigh.rotation.x+=k*(-.45-.86*lift-.25*swing-thigh.rotation.x)
    shin.rotation.x+=k*(.61+1.02*lift+.49*swing-shin.rotation.x)
    boot.rotation.x+=k*(-thigh.rotation.x-shin.rotation.x-boot.rotation.x)
    boot.rotation.y*=1-k
    const v=(u+1)%2
    const slide=2*smooth(.94,1.96,v)-v
    const target=new T.Vector3(sign*107,1080+pitch*(.85+slide),245+pitch*slide*.27)
    if(!p.feedCarry||sign>0)grip(limb,root.localToWorld(target),k)
  }
}

function carry(rig,p,t,kind){
  const {root,limbs}=rig
  const job=p.active?.chore
  const taking=!!loads[job]
  const hay=kind==='hay'
  const amount=taking?smooth(.04,feedPickupPhase,t):1
  const low=taking?scoop(t):returning(job)?lower(t):0
  const pour=offering(job)?smooth(.17,.97,t):0
  // Tuck the load against the hip and free one hand for the rungs.
  const rung=ladderProgress(p)
  const tuck=p.active?.ladder?smooth(0,.085,rung)*(1-smooth(.89,1,rung)):0
  const scale=actorScale(p),width=root.scale.x
  const size=hay?bundleScale/scale:1.93
  let x=-165*tuck,y=rig.pelvis.position.y+121-155*low-49*pour-35*tuck
  let z=212+119*low+142*pour-134*tuck,angle=tuck*(hay?1.35:0)
  if(p.active?.throwItem?.kind==='feed'){
    const {wind,release}=throwStroke(p)
    y+=97*release-76*wind
    z+=124*release-37*wind
  }
  if(hay&&low&&p.active?.rackHeight!=null){
    const rack=p.onLoft?hayRacks.loft:hayRacks.floor
    const [u,v]=barnLocal(p.x,feet(p))
    const a=p.heading+hayBarn.yaw
    const dx=rack.x-u,dz=rack.z-v
    x=low*(dx*Math.sin(a)-dz*Math.cos(a))/scale
    z+=((dx*Math.cos(a)+dz*Math.sin(a))/scale-z)*low
    y+=(p.active.rackHeight/scale-y)*low
    angle=Math.atan2(-Math.sin(a),-Math.cos(a))*low
  }
  if(!taking||t>feedPickupPhase){
    const items=rig.farmLoads??={}
    const item=items[kind]??=heldFeed(root,kind)
    item.visible=true
    item.position.set(x/width,y,z)
    item.rotation.set(pour*(hay?.28:1.15),angle,0)
    item.scale.set(size/width,size,size)
  }
  root.updateWorldMatrix(true,true)
  for(const limb of limbs){
    const side=limb.sign*(hay?50*size:72)
    const pad=new T.Vector3((x+side*Math.cos(angle))/width,y-(hay?22*size:15),z-11-side*Math.sin(angle))
    grip(limb,root.localToWorld(pad),limb.sign>0?amount*(1-tuck):amount)
  }
}

export function farmPose(rig,p,t){
  const items=rig.farmLoads
  if(items?.hay)items.hay.visible=false
  if(items?.grain)items.grain.visible=false
  const kind=p.feedCarry||loads[p.active?.chore]
  if(kind)carry(rig,p,t,kind)
  if(p.active?.ladder)ladder(rig,p)
  if(p.doorAction)handle(rig,p,p.doorAction)
  else if(p.active?.chore==='latch'&&p.active.started){
    handle(rig,p,{progress:t,height:doorHeight('gate'),target:doorHandle(p,'gate')})
  }
}
