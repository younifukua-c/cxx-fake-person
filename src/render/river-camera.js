import {riverX} from '../core/valley-space.js'
import {depth} from '../core/gait.js'
import {troutAt} from '../core/river.js'
import {vertical} from './actor-contacts.js'
import {touchesBranch} from './branch-motion.js'
import {bucketGrip,fishLevel,rackSegment} from './fishing-motion.js'

// Swing around the same planted feet. The bucket and fish sit at different
// heights, so unproject a click onto the relevant plane before testing it.
export const bankAngle=1.23
// Project the physical handles before moving the camera. Only their shafts
// can be picked up. Touching the water never selects a tool or a fish.
export function rackAt(x,y,hero,life){
  if(hero&&life&&hero.zone==='yard'&&!hero.walking&&touchesBranch([x,y],life,hero))return 'sapling'
  if(Math.abs(x-riverX(2772))>290||y<730||y>958)return null
  let best=10,found=null
  for(const tool of ['spear','branch']){
    const [[u,v],[a,b]]=rackSegment(tool).map(([i,h,z])=>[i,z*depth-h*vertical])
    const dx=a-u,dy=b-v
    const t=Math.min(1,Math.max(0,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy)))
    const d=Math.hypot(x-u-dx*t,y-v-dy*t)
    if(d<best){best=d;found=tool}
  }
  return found
}
export function waterPoint(hero,[a,b],angle=0){
  const r=a-hero.x,s=(b-hero.y+vertical*fishLevel)/depth
  return [hero.x+r*Math.cos(angle)+s*Math.sin(angle),
    hero.y+depth*(-r*Math.sin(angle)+s*Math.cos(angle))-vertical*fishLevel]
}
export function riverTarget(id,hero,time,angle){
  const [x,y]=id==='draw'?[bucketGrip[0],bucketGrip[2]*depth-vertical*34]:troutAt(time)
  const h=id==='draw'?34:fishLevel
  const dx=x-hero.x,dz=(y+vertical*h-hero.y)/depth
  return [hero.x+dx*Math.cos(angle)-dz*Math.sin(angle),
    hero.y+depth*(dx*Math.sin(angle)+dz*Math.cos(angle))-vertical*h]
}
export function aimAtWater(id,p,t,angle,from,to){
  if(id==='spear')return [waterPoint(p,from,angle),waterPoint(p,to,angle)]
  if(!angle)return [from,to]
  const [u,v]=riverTarget(id,p,t,angle)
  const [x,y]=id==='draw'?[riverX(2508),955]:troutAt(t)
  return [from,to].map(([a,b])=>[a-u+x,b-v+y])
}
