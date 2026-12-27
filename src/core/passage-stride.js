import {mainPassage,sparePassage} from './bedroom-passages.js'
import {primaryPassage} from './primary-bath.js'
import {bathroomPassage} from './wash-layout.js'
import {actorScale,depth,smooth} from './gait.js'
import {shoulderOffset} from './actor-spec.js'
import {feet,walkY} from './walk-plane.js'

const passages=[mainPassage,sparePassage,bathroomPassage,primaryPassage]
const local=(d,[x,y])=>d.local(x,feet({x,y,zone:'hall'}))

export function nearPassage(p){
  const floor=feet(p)
  return passages.some(door=>{
    const [along,out]=door.local(p.x,floor)
    return Math.abs(out)<150&&Math.abs(along)<door.width/2+75
  })
}

// Once the intended bearing intersects the opening, use the same narrow
// walk lane as a resident. Never pull a sideways walker around a wall.
export function approachPassage(p,area,x,z){
  const foot=feet(p)
  for(const d of passages){
    const [u,v]=d.local(p.x,foot)
    if(Math.abs(v)>106||Math.abs(u)>d.width/2+5)continue
    const ca=Math.cos(d.angle),sa=Math.sin(d.angle)
    const along=ca*x-sa*z,out=sa*x+ca*z
    const side=Math.sign(out)
    if(Math.abs(out)<.67||v*side>=0||Math.abs(u-v*along/out)>d.width/2-3)continue
    const [a,b]=d.point(0,side*85)
    const target=area.nearest([a,walkY(a,b,'hall')])
    if(local(d,target)[1]*side<60)continue
    const path=area.route([p.x,p.y],target)
    let previous=v*side
    const passes=path.every(point=>{
      const [s,t]=local(d,point)
      const advance=t*side-previous
      previous=t*side
      return Math.abs(s)<d.width/2+5&&advance>=-6
    })
    if(passes&&previous>60)return target
  }
}

// Walkable polygons already include a body margin. Only fold both elbows
// where the spare space on both sides is too small for the arm swing.
export function turnShoulders(p,area,dt){
  const g=p.gait
  let target=0
  if(area&&p.zone==='hall'&&p.walking&&!p.rising&&!p.doorAction&&!p.seatContact){
    const reach=actorScale(p)*(shoulderOffset(p.profile.appearance.model)+50)*(p.frameWidth??1)
    const x=Math.cos(p.heading),z=Math.sin(p.heading)
    const ahead=Math.min(20,p.speed*.15),px=p.x+ahead*x,fy=feet(p)+ahead*z*depth
    function margin(side){
      for(const width of [.32,.61,.9,1.18]){
        const d=side*reach*width,ax=px+z*d
        if(!area.walkable([ax,walkY(ax,fy-x*d*depth,p.zone)]))return width
      }
      return 1.5
    }
    if(area.walkable([px,walkY(px,fy,p.zone)])){
      const left=margin(1),right=margin(-1)
      const tight=1-smooth(1.1,2.25,left+right)
      // Keep the same leading shoulder across the midpoint of a gap.
      const side=Math.abs(g.squeeze)>.12?Math.sign(g.squeeze):left>=right?1:-1
      target=side*tight*smooth(3,40,p.speed)
    }
  }
  const delta=target-(g.squeeze||0)
  g.squeeze=(g.squeeze||0)+delta*(1-Math.exp(-dt*(target?12:7)))
  if(Math.abs(g.squeeze)<.001)g.squeeze=0
}
