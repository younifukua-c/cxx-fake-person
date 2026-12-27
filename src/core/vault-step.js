import {depth} from './country-space.js'
import {centimeters} from './home-scale.js'
import {feet} from './walk-plane.js'
import {smooth} from './gait.js'

const personalSpace=centimeters(47)
const liftPhase=.28,crest=centimeters(7)

export function vaultPath(p,dx,dz,length,clearance,rise){
  // Invert the cosine travel curve. When already against an armrest, let
  // the knees clear it before starting forward instead of popping upward.
  const contact=Math.acos(1-2*Math.max(0,clearance)/length)/Math.PI
  const lead=contact<liftPhase?(liftPhase-contact)/(1-2*contact):0
  return {x:p.x,y:p.y,dx,dz,length,lead,peak:rise+crest,duration:.58+length/centimeters(370)}
}

// Test an entire swept path, including the two landing footprints. Route
// coordinates use the projected map, distances use uncompressed floor depth.
export function vaultOccupied(p,people,v,distance=0){
  return people.some(other=>{
    if(other===p||other.absent||other.private||other.zone!==p.zone)return false
    const x=other.x-v.x,z=(feet(other)-v.y)/depth
    const ahead=x*v.dx+z*v.dz
    if(ahead<distance-personalSpace)return false
    const d=Math.max(0,Math.min(v.length,ahead))
    return Math.hypot(x-v.dx*d,z-v.dz*d)<personalSpace
  })
}

export function advanceVault(p,j,dt,people){
  const v=j.vault
  // If a passer-by enters the landing, reverse the same checked path.
  // A late input release or a change of camera bearing cannot steer it.
  const distance=(p.x-v.x)*v.dx+(p.y-v.y)*v.dz/depth
  if(j.elapsed<j.duration&&!v.returning&&people&&vaultOccupied(p,people,v,distance)){
    v.returning=true
    j.duration=2*j.elapsed
  }
  j.elapsed+=dt
  const t=(v.returning?Math.max(0,j.duration-j.elapsed):Math.min(j.duration,j.elapsed))/v.duration
  const progress=Math.min(1,Math.max(0,(t-v.lead)/(1-2*v.lead)))
  const d=v.length*(1-Math.cos(Math.PI*progress))*.5
  p.x=v.x+v.dx*d
  p.y=v.y+v.dz*d*depth
  const old=j.height
  j.height=(v.peak-crest)*smooth(0,liftPhase,Math.min(t,1-t))+crest*Math.sin(Math.PI*t)**2
  if(j.elapsed<j.duration)j.phase=t
  j.velocity=(j.height-old)/dt
}
