import {depth} from './country-space.js'
import {centimeters} from './home-scale.js'
import {furniture} from './furniture.js'
import {clearOverSofa,level} from './room.js'
import {jumpHeadroom,tryJump} from './player-jump.js'
import {vaultOccupied,vaultPath} from './vault-step.js'

// Seat-local outline including rolled arms and the tilted 104-unit back.
// The walking footprint is deliberately larger than the upholstery.
const c=Math.cos(.45),s=Math.sin(.45),halfWidth=145,front=-58,back=64
const rise=centimeters(89),reach=centimeters(105),span=centimeters(290)
const shoe=centimeters(14)
function clip(x,d,lo,hi){
  if(Math.abs(d)<1e-8)return x<lo||x>hi?[Infinity,-Infinity]:[-Infinity,Infinity]
  const a=(lo-x)/d,b=(hi-x)/d
  return a<b?[a,b]:[b,a]
}

function crossing(p,people,dx,dz){
  const [ox,oy]=furniture.sofa.origin
  const x=p.x-ox,z=(p.y-oy)/depth+4
  const [sideIn,sideOut]=clip(x*c-z*s,dx*c-dz*s,-halfWidth,halfWidth)
  const [endIn,endOut]=clip(x*s+z*c,dx*s+dz*c,front,back)
  const enter=Math.max(sideIn,endIn),leave=Math.min(sideOut,endOut)
  if(enter<0||enter>reach||leave-enter<shoe*2||leave>span-shoe*2)return
  const start=[p.x,p.y],at=d=>[p.x+dx*d,p.y+dz*d*depth]
  for(let length=leave+shoe*2;length<=span;length+=2){
    const end=at(length)
    if(!level.walkable(end))continue
    if(!clearOverSofa(start,end))return
    const clearance=Math.min(enter,length-leave)-shoe
    const route=vaultPath(p,dx,dz,length,clearance,rise)
    if(vaultOccupied(p,people,route))return
    for(let d=0;d<length+6;d+=6){
      if(jumpHeadroom(p,...at(Math.min(length,d)))<route.peak)return
    }
    return route
  }
}

// A stationary space press never chooses a direction for the player.
export function jumpFromStride(world,dx,dz){
  const actor=world.player,p=actor.person,size=Math.hypot(dx,dz)
  if(!size||p.jump||p.zone!=='hall')return tryJump(p)
  const route=crossing(p,world.all,dx/size,dz/size)
  if(!route)return tryJump(p)
  if(!tryJump(p,route))return false
  actor.stop()
  p.target=Math.atan2(dz,dx)
  return true
}
