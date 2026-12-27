import {centimeters} from './home-scale.js'
import {depth} from './country-space.js'
import {feet} from './walk-plane.js'
import {doorLocal,porchEntry} from './door-space.js'
import {mainPassage,sparePassage} from './bedroom-passages.js'
import {bathroomPassage} from './wash-layout.js'
import {primaryPassage} from './primary-bath.js'
import {ceilingHeight,pendants} from './ceiling-layout.js'
import {advanceVault} from './vault-step.js'

const gravity=centimeters(981),settle=.15,headRadius=centimeters(14)
const doors=[mainPassage,sparePassage,primaryPassage,bathroomPassage]
const track=centimeters(205)

// Use the same floor plane as the feet, including the kitchen correction.
// The deep double rail in the bathroom projects farther than the bedroom trim.
export function jumpHeadroom(p,x=p.x,y=p.y){
  if(p.zone!=='hall'&&p.zone!=='yard')return Infinity
  const floor=feet({zone:p.zone,x,y})
  let high=p.zone==='hall'?ceilingHeight:Infinity
  const [u,v]=doorLocal(p.zone,'front',x,floor)
  if(Math.abs(u)<porchEntry.half+headRadius&&Math.abs(v)<10+headRadius)high=269.5
  if(p.zone==='hall'){
    for(const door of doors){
      const [along,out]=door.local(x,floor)
      if(Math.abs(along)>door.width/2+headRadius)continue
      const bath=door===bathroomPassage
      if(out>headRadius+19||out<-(headRadius+(bath?48:19)))continue
      high=Math.min(high,bath?253:track)
    }
    for(const [,[cx,cy],h,scale] of pendants){
      if(Math.hypot(x-cx,(floor-cy)/depth)<headRadius+22.5*scale)high=Math.min(high,h-15*scale)
    }
  }
  return Math.max(0,high-p.height-centimeters(4))
}

// Only a checked vault may leave the walking area. Ordinary jumps keep
// their current horizontal route, including stops at walls and furniture.
export function tryJump(p,vault){
  if(!p||p.jump||!Number.isFinite(p.height)||p.height<=0||p.private||p.absent||p.recovery||
    p.seat||p.seatGoal||p.rising||p.bed||p.active||p.doorAction||p.reserved||p.focus||p.exchange||
    p.reaction||p.holding||p.transfer||p.serving||p.houseCarry||p.feedCarry||p.cupId||p.cupMotion||
    p.heatGear||p.fishing||p.housework||p.phonePose||p.task&&p.task!=='idle')return false
  if(vault){
    p.jump={height:0,velocity:0,phase:0,landing:0,duration:vault.duration,elapsed:0,vault}
    return true
  }
  let rise=Math.min(jumpHeadroom(p),centimeters(p.running?39:p.walking?35:31))
  // Anticipate a lintel on the approach, before a running head reaches it.
  if(p.walking&&p.speed>0){
    const reach=p.speed*Math.sqrt(2*rise/gravity)
    for(let d=15;d<reach+15;d+=15){
      const step=Math.min(d,reach)
      rise=Math.min(rise,jumpHeadroom(p,p.x+Math.cos(p.heading)*step,p.y+Math.sin(p.heading)*step*depth))
    }
  }
  if(!(rise>=centimeters(5)))return false
  const velocity=Math.sqrt(2*gravity*rise)
  p.jump={height:0,velocity,phase:0,landing:0,duration:2*velocity/gravity,elapsed:0}
  return true
}

export function advanceJump(p,dt,footstep,people){
  const j=p.jump
  if(!j||!(dt>0))return
  if(j.vault)advanceVault(p,j,dt,people)
  else j.elapsed+=dt
  if(j.elapsed<j.duration){
    if(j.vault)return
    j.phase=j.elapsed/j.duration
    j.velocity=gravity*(j.duration/2-j.elapsed)
    j.height=.5*gravity*j.elapsed*(j.duration-j.elapsed)
    return
  }
  if(j.phase<1)footstep?.(p,1)
  j.height=j.velocity=0
  j.phase=1
  j.landing=Math.min(1,(j.elapsed-j.duration)/settle)
  if(j.landing===1)p.jump=null
}
