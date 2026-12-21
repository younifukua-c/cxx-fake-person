import definitions from '../stories/furniture.json' with {type:'json'}
import {qualified} from './skills.js'

// Positions are projected floor coordinates. The boundary already includes
// shoulder and stride clearance. It applies whether or not anyone can move it.
export function place(item,origin=item.origin){
  const offset=([x,y])=>[x+origin[0],y+origin[1]]
  const seat=item.seat
  return {...item,origin,boundary:item.boundary.map(offset),
    seat:seat&&{at:offset(seat.feet),approach:offset(seat.approach),face:seat.face}}
}

export const furniture=Object.fromEntries(Object.entries(definitions).map(([id,item])=>[id,place(item)]))
export function canArrange(profile,item){
  return !!item?.requires?.furnishing&&qualified(profile,item.requires)
}

export function station(job){
  if(!job.seat)return job
  const seat=furniture[job.seat]?.seat
  if(!seat)throw Error('未知座位 '+job.seat)
  return {...job,at:seat.at,face:seat.face}
}
