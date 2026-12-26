import {craftSpot,ownsBranch} from '../core/branch-craft.js'
import {shaftLength} from '../core/river.js'
import {actorScale,depth,smooth} from '../core/gait.js'
import {onEstate,yardOrigin} from '../core/property-space.js'
import {vertical} from './actor-contacts.js'

const mix=(a,b,t)=>a+(b-a)*t
const move=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const advance=(a,n,d)=>a.map((v,i)=>v+n[i]*d)
const project=([x,h,z])=>[x,z*depth-h*vertical]
const width=shaftLength-45
const fallen=[craftSpot[0]-width,5.6,craftSpot[1]/depth+48]
const along=[1,0,0]

// Carry the butt at the opposite hip. Rotate the entire shaft with the
// torso, including through the doorway where the ground plane changes.
export function sling(p){
  const [x,y]=onEstate(p.zone,p.x,p.y)
  const h=p.zone==='hall'?21:0
  const base=[x-yardOrigin[0],h,(y-yardOrigin[1]+h*vertical)/depth]
  const c=Math.cos(p.heading),s=Math.sin(p.heading)
  const right=[s,0,-c],behind=[-c,0,-s]
  const center=advance(advance(base,behind,32),right,-65)
  center[1]+=17
  const axis=[.48*s,Math.sqrt(1-.48**2),-.48*c]
  return {center,axis}
}

export function branchPose(p,held){
  const carry=sling(p)
  const waiting=held.cuts<0
  const rise=waiting?smooth(0,1,held.stroke):1
  const ready=waiting?0:held.lastCut?1:smooth(0,.15,held.elapsed)
  const stroke=waiting?0:Math.max(held.stroke,held.lastCut?1-smooth(.02,.24,held.elapsed):0)
  const knife=ready*(1-smooth(.02,.26,held.stow))
  const stow=smooth(.18,1,held.stow)
  // Sweep around the right shoulder first, then let the butt settle
  // behind the left hip. Do not interpolate the endpoints independently.
  const arc=Math.sin(Math.PI*stow)
  const axis=move(along,carry.axis,stow)
  axis[2]-=.46*arc
  const d=Math.hypot(...axis)
  axis.forEach((n,i)=>axis[i]=n/d)
  const work=move(fallen,[p.x-width,127,p.y/depth+55],rise)
  const grip=move(advance(work,along,width-24),advance(carry.center,carry.axis,162),stow)
  grip[0]+=70*arc
  grip[1]+=56*arc
  const center=advance(grip,axis,-mix(width-24,162,stow))
  const rear=advance(center,axis,width+10+34*stroke)
  // Looking towards the player, the worker's right palm braces the
  // wood on screen left. Keep the other wrist above the visible bevel.
  rear[1]+=knife*30
  rear[2]-=knife*10
  const front=grip
  const relative=([x,h,z])=>[x-p.x,h,z-p.y/depth]
  const lean=mix(1.06,.25,rise)*(1-stow)
  return {center,axis,rear,front,knife,stroke,lean,drop:66*(1-rise),maxDrop:407,leftAxis:knife>.4?[0,-.93,.36]:axis,
    tool:'sapling',chore:'carve',scale:actorScale(p),right:relative(front),left:relative(rear)}
}

export function branchLocation(life,p,pose){
  if(!life?.sapling&&pose?.tool!=='sapling')return {center:fallen,axis:along}
  if(!ownsBranch(life,p)&&pose?.chore!=='carve')return null
  if(p.absent||p.private||p.visibility===0)return null
  return pose?.tool==='sapling'?pose:sling(p)
}

export function branchLine(life,p){
  const at=branchLocation(life,p)
  return at?[project(at.center),project(advance(at.center,at.axis,shaftLength))]:null
}
export function cutStart(p){
  return project([p.x+11,131,p.y/depth+55])
}

export function touchesBranch(point,life,p){
  const line=branchLine(life,p)
  if(!line)return false
  const [[x,y],[u,v]]=line
  const dx=u-x,dy=v-y
  const t=Math.max(0,Math.min(1,((point[0]-x)*dx+(point[1]-y)*dy)/(dx*dx+dy*dy)))
  return Math.hypot(point[0]-x-dx*t,point[1]-y-dy*t)<12
}
