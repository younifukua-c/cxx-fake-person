import {atBarn} from './estate-layout.js'
import {barnStops,hayloft,loftLanding} from './barn-space.js'
import {plan} from './navigation.js'
import {depth} from './country-space.js'
import {yard} from './grounds.js'

export const loftFloor=plan([[-56,-797],[180,-797],[180,-1060],[-56,-1060]].map(([x,z])=>atBarn(x,z)),[])
export const loftProjection=hayloft.height*Math.sqrt(1-depth*depth)
const threshold=up=>up?barnStops.ladder.at:loftLanding
const near=(p,[x,y])=>p.zone==='yard'&&Math.hypot(x-p.x,(y-p.y)/depth)<25

// Persist only a reached landing. On a mid-climb reload the actor starts
// at the last stable footprint, with the same inventory and no callback.
export function restoreLoft(actor,at,heading){
  actor.relocate(loftFloor,'yard',at,heading)
  actor.person.onLoft=true
}

export function climb(actor,up,arrive){
  const p=actor.person
  if(p.private||p.active||p.walking||p.recovery||p.holding||p.transfer||p.cupMotion||p.cupId||
    p.serving||p.fishing||p.absent||!!p.onLoft===up||!near(p,threshold(up)))return false
  if(actor.perform('tend',3.45,()=>{
    if(!!p.onLoft===up||!near(p,threshold(up)))return
    if(up)restoreLoft(actor,loftLanding,p.heading)
    else{
      delete p.onLoft
      actor.relocate(yard,'yard',barnStops.ladder.at,p.heading)
    }
    arrive?.()
  })===false)return false
  p.target=barnStops.ladder.face
  p.active.ladder=up?'up':'down'
  return true
}

// Rungs support the body between two short weight transfers. Both the
// limb animation and the rendered base sample this same reversible path.
export function ladderProgress(p){
  if(!p?.active?.ladder||!p.active.started)return p?.onLoft?1:0
  const r=Math.min(1,p.phase/p.active.duration)
  return p.active.ladder==='up'?r:1-r
}
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function barnOffset(p){
  const t=ladderProgress(p)
  if(!p.active?.ladder||!p.active.started)return [0,t*hayloft.height,0]
  const f=ease((t-.07)/.82)
  const step=f*hayloft.rungs
  const h=(Math.floor(step)+ease(step%1))/hayloft.rungs
  const along=.14*ease(t/.1)+.48*f+.38*ease((t-.88)/.12)
  const [x,y]=barnStops.ladder.at,[u,v]=loftLanding
  return [x+(u-x)*along-p.x,hayloft.height*h,(y+(v-y)*along-p.y)/depth]
}
