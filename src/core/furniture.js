import definitions from '../stories/furniture.json' with {type:'json'}
import {qualified} from './skills.js'

// Positions are projected floor coordinates. The boundary already includes
// shoulder and stride clearance. It applies whether or not anyone can move it.
export function place(item,origin=item.origin){
  const offset=([x,y])=>[x+origin[0],y+origin[1]]
  const seat=(s,entry)=>({at:offset(s.feet),entry:offset(s.entry??entry),
    approach:offset(s.approach),face:s.face,setback:s.setback,drop:s.drop})
  return {...item,origin,boundary:item.boundary.map(offset),
    seat:item.seat&&seat(item.seat,item.seat.approach),
    seats:Object.fromEntries(Object.entries(item.seats||{}).map(([id,v])=>[id,seat(v,v.feet)]))}
}

export const furniture=Object.fromEntries(Object.entries(definitions).map(([id,item])=>[id,place(item)]))
export const seats=Object.fromEntries(Object.entries(furniture).flatMap(([id,f])=>[
  ...(f.seat?[[id,f.seat]]:[]),...Object.entries(f.seats).map(([key,v])=>[id+'-'+key,v])
]))
export function canArrange(profile,item){
  return !!item?.requires?.furnishing&&qualified(profile,item.requires)
}

export function station(job){
  if(!job.seat)return job
  const seat=seats[job.seat]
  if(!seat)throw Error('未知座位 '+job.seat)
  return {...job,at:seat.at,face:seat.face}
}
