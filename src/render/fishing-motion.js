import {riverX} from '../core/valley-space.js'
import {fishLevel,gripRange,immersion,rearGrip,shaftLength} from '../core/river.js'
import {actorScale,depth,smooth} from '../core/gait.js'
import {vertical} from './actor-contacts.js'
import {branchPose,sling} from './branch-motion.js'

const mix=(a,b,t)=>a+(b-a)*t
const move=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const advance=(a,n,d)=>a.map((v,i)=>v+n[i]*d)

export {fishLevel,shaftLength}
export const handleHeight=68
export const bucketGrip=[riverX(2508),handleHeight+3.5,985/depth]
export const spearStand=[riverX(2741),130,997/depth-27]
export const branchStand=advance(spearStand,[0,-29,-7],1)
export const restAxis=[-Math.sqrt(1-.11**2-.215**2),.11,.215]
export function rackSegment(tool){
  const start=advance(tool==='branch'?branchStand:spearStand,restAxis,-58)
  return [start,advance(start,restAxis,shaftLength)]
}

// The same two world-space grip points drive the props and arm reach.
// Positions returned to the rig are relative to the worker's feet.
function draw(origin,u){
  const dip=smooth(.1,.43,u),pull=smooth(.48,.92,u)
  const fill=smooth(.4,.53,u)
  const lift=Math.sin(Math.PI*pull)
  const lower=smooth(.32,.44,u)*(1-smooth(.49,.63,u))
  const hold=move(bucketGrip,[riverX(2508),83,978/depth],dip)
  const center=move(hold,advance(origin,[1,121,-46],1),pull)
  center[1]+=lift*16-42*lower
  center[2]-=lift*9
  const bend=(1-pull)*(.66+.34*lower)
  return {center,axis:[-1,0,0],lean:.23+.69*bend,drop:10+47*bend,
    rear:advance(center,[1,0,0],9),front:advance(center,[-1,0,0],9),
    handle:.73*smooth(.15,.32,u)*(1-smooth(.61,.82,u)),
    tilt:1.23*smooth(.22,.39,u)*(1-smooth(.49,.61,u)),fill}
}

function cast(origin,u,hit,tool,pull,pickup,striking,caught,retained,carry){
  const [x,y]=hit??[riverX(2775),914]
  const strike=[x,fishLevel,(y+fishLevel*vertical)/depth]
  const drive=smooth(.035,immersion,u),recover=smooth(immersion+.09,.78,u)
  const stow=retained?0:smooth(.84,1,u)
  // Carry the butt outside the cheek. Turn the right shoulder forward so
  // the rear hand can follow the shaft without reaching through the face.
  const reach=advance(origin,rearGrip(x-origin[0]),1)
  const direction=strike.map((value,i)=>value-reach[i])
  const distance=Math.hypot(...direction)
  const towards=direction.map(v=>v/distance)
  const angle=pickup*(1-stow)
  const line=move(carry?.axis??restAxis,towards,angle)
  if(carry)line[2]-=.6*Math.sin(angle*Math.PI)
  const axis=line.map(v=>v/Math.hypot(...line))
  // Lift the catch through the surface by pivoting about the rear palm.
  // Keep the wood rigid and leave both grips on the shaft as it rises.
  const hooked=striking&&caught===true&&u>=immersion
  if(hooked){
    const pitch=Math.asin(axis[1])+.36*recover
    const factor=Math.cos(pitch)/Math.hypot(axis[0],axis[2])
    axis[0]*=factor
    axis[1]=Math.sin(pitch)
    axis[2]*=factor
  }
  const gripAtRest=carry?advance(carry.center,carry.axis,171):advance(rackSegment(tool)[1],restAxis,-235)
  const handDistance=Math.min(distance,gripRange)
  const rear=move(gripAtRest,advance(strike,towards,-handDistance),angle)
  // Cock the shaft against both palms. During aiming the point tracks the
  // chosen patch of water, never the trout. Both hand targets and the prop
  // are derived from this same straight shaft throughout the thrust.
  const load=.43+.57*Math.max(0,Math.min(1,pull))
  const lift=angle*((1-drive)*load+recover*(1-.57*smooth(.84,1,u)))
  rear[1]+=lift*27
  // Draw the rod clear of the other shelf before turning it out over the
  // water. The palms slide apart as the shoulders settle over the bank.
  const arc=Math.sin(angle*Math.PI)
  rear[2]-=27*arc
  if(carry){
    rear[0]-=37*arc
    rear[1]+=31*arc
  }
  // Keep the butt in the rear palm through the turn, sliding the hands
  // forward again only once the shaft clears the worker's shoulder.
  const turn=smooth(0,.44,angle)*(1-smooth(.85,1,angle))
  const atRest=carry?shaftLength-171:235
  const tip=advance(rear,axis,mix(mix(atRest,handDistance,angle),gripRange,turn))
  const center=advance(tip,axis,-shaftLength)
  const front=advance(rear,axis,23-3*drive+3*recover-6*arc)
  const bend=drive*(1-recover)
  const stoop=tool==='branch'?1-angle:0
  const lean=.22+.39*bend+.29*stoop+.25*arc+.15*angle*(1-bend)
  return {axis,tip,center,rear,front,strike,tool,lean,twist:.56*angle,drop:11+18*bend+16*stoop,
    hooked,haul:recover,stow}
}

export function fishingPose(person){
  const job=person?.active
  const held=person?.fishing
  if(held?.craft)return branchPose(person,held)
  const drawing=job?.chore==='draw'&&job.started
  const striking=job?.chore==='spear'&&job.started&&job.hit
  if(!drawing&&!striking&&!held?.tool)return null
  const u=drawing||striking?Math.min(1,Math.max(0,person.phase/job.duration)):0
  const origin=[person.x,0,person.y/depth]
  const equipment=(striking?job.tool:null)??held?.tool??'spear'
  const tool=typeof equipment==='string'?equipment:equipment.source==='sapling'?'sapling':'branch'
  const pull=(striking?job.pull:null)??held?.pull??1
  const pickup=striking?1:smooth(0,.43,held?.elapsed??1)
  const pose=drawing?draw(origin,u):cast(origin,u,striking?job.hit:held.aim,tool,pull,pickup,
    !!striking,job?.caught,!!held?.tool,tool==='sapling'?sling(person):null)
  const relative=p=>p.map((v,i)=>v-origin[i])
  return {...pose,progress:u,heading:job?.heading,chore:drawing?'draw':'spear',scale:actorScale(person),
    right:relative(pose.rear),left:relative(pose.front)}
}
