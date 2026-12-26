import definitions from '../stories/furniture.json' with {type:'json'}
import {qualified} from './skills.js'
import {hearthMarks} from './hearth.js'

// Positions are projected floor coordinates. The boundary already includes
// shoulder and stride clearance. It applies whether or not anyone can move it.
export function place(item,origin=item.origin){
  const offset=([x,y])=>[x+origin[0],y+origin[1]]
  const seat=(s,entry)=>({at:offset(s.feet),entry:offset(s.entry??entry),pad:s.pad&&offset(s.pad),hit:s.hit,
    approach:offset(s.approach),face:s.face,setback:s.setback,drop:s.drop})
  return {...item,origin,boundary:item.boundary.map(offset),aisle:item.aisle?.map(offset),
    seat:item.seat&&seat(item.seat,item.seat.approach),
    seats:Object.fromEntries(Object.entries(item.seats||{}).map(([id,v])=>[id,seat(v,v.feet)]))}
}

export const furniture=Object.fromEntries(Object.entries(definitions).map(([id,item])=>[id,place(item)]))
export const seats=Object.fromEntries(Object.entries(furniture).flatMap(([id,f])=>[
  ...(f.seat?[[id,f.seat]]:[]),...Object.entries(f.seats).map(([key,v])=>[id+'-'+key,v])
]))
export function seatAt(x,y){
  return Object.keys(seats).find(id=>{
    const {pad,hit}=seats[id]
    if(!pad||!hit)return false
    const [width,above,below]=hit
    // At backrest height the rails are narrower and behind the pad.
    const back=y<pad[1]-17
    const cx=pad[0]-(back?19*Math.cos(seats[id].face):0)
    return Math.abs(x-cx)<(back?width*.65:width)&&y>pad[1]-above&&y<pad[1]+below
  })
}
export function canArrange(profile,item){
  return !!item?.requires?.furnishing&&qualified(profile,item.requires)
}

export function station(job){
  if(job.hearth){
    if(!Object.hasOwn(hearthMarks,job.hearth))throw Error('未知炉前站位 '+job.hearth)
    return {...job,...hearthMarks[job.hearth]}
  }
  if(!job.seat)return job
  const seat=seats[job.seat]
  if(!seat)throw Error('未知座位 '+job.seat)
  return {...job,at:seat.at,face:seat.face}
}
