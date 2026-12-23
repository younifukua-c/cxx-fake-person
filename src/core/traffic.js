import {depth,height} from './gait.js'

// Distances in the walking plane. The projected Y axis is foreshortened.
const reach=(a,b)=>(height(a)+height(b))*.13
const gap=([x,y],p)=>Math.hypot(x-p.x,(y-p.y)/depth)
const sharesFloor=(a,b)=>a!==b&&!b.absent&&!b.private&&(a.zone||'hall')===(b.zone||'hall')
// Leave a little margin between planned clearance and a physical stop.
const bodyRadius=(a,b)=>reach(a,b)*.88
function distanceToWalk(a,b,p){
  const dx=b[0]-a[0],dz=(b[1]-a[1])/depth
  const x=p.x-a[0],z=(p.y-a[1])/depth
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)))
  return Math.hypot(x-dx*t,z-dz*t)
}

function footprint(p,radius){
  // Circumscribe the clearance circle so the straight edges are safe too.
  const sides=10,r=radius/Math.cos(Math.PI/sides)
  return Array.from({length:sides},(_,i)=>{
    const angle=i*2*Math.PI/sides
    return [p.x+r*Math.cos(angle),p.y+r*depth*Math.sin(angle)]
  })
}

function detour(area,walker,occupied,from,to){
  const clear=(a,b)=>occupied.every(p=>{
    const radius=reach(walker,p)
    // Two people may already be close after a hand-off. Allow separation.
    const limit=a===from?Math.min(radius,gap(a,p)):radius
    return distanceToWalk(a,b,p)>=limit-.001
  })
  const corners=occupied.flatMap(p=>footprint(p,reach(walker,p)))
  return area.route(from,to,{corners,clear})
}

// No new graph on an unobstructed walk.
export function walkPast(area,walker,people,from,to){
  const route=area.route(from,to)
  const occupied=people.filter(other=>sharesFloor(walker,other)&&!other.walking)
  const clear=(a,b)=>occupied.every(p=>distanceToWalk(a,b,p)>=reach(walker,p)-.001)
  if(route.every((point,i)=>clear(i?route[i-1]:from,point)))return route
  return detour(area,walker,occupied,from,to)??route
}

// A person can step into a passage after a route was computed. Look ahead
// and keep the pending action until the passage really opens up.
export function obstruction(walker,people,goal){
  const from=[walker.x,walker.y]
  return people.find(p=>{
    if(!sharesFloor(walker,p))return false
    const d=gap(from,p)
    return d<reach(walker,p)+14&&distanceToWalk(from,goal,p)<Math.min(d,bodyRadius(walker,p))-.001
  })
}

export function passBy(area,walker,people,route){
  const occupied=people.filter(p=>sharesFloor(walker,p))
  const end=route.findIndex(point=>occupied.every(p=>gap(point,p)>=reach(walker,p)-.001))
  if(end<0)return false
  const path=detour(area,walker,occupied,[walker.x,walker.y],route[end])
  if(!path)return false
  route.splice(0,end+1,...path)
  return true
}

// Two walkers face to face in a one-person passage. Look for a clear
// shoulder along the oncoming route. Keep the original waypoints (including
// a chair entry), arrival callback and destination for the return leg.
export function stepAside(area,walker,people,route,other){
  if(!other.walking||!other.goal||other.yielding||other.blocker!==walker.id)return
  const occupied=people.filter(p=>sharesFloor(walker,p))
  const start=[walker.x,walker.y]
  const lane=[[other.x,other.y],...area.route([other.x,other.y],other.goal)]
  const radius=reach(walker,other)+8
  for(let i=1;i<lane.length;i++){
    const a=lane[i-1],b=lane[i]
    const dx=b[0]-a[0],dy=(b[1]-a[1])/depth
    const length=Math.hypot(dx,dy)
    if(length<1)continue
    const steps=Math.ceil(length/42)
    for(let j=0;j<=steps;j++)for(const side of [-1,1]){
      const offset=side*radius*1.13/length
      const xy=[a[0]+dx*j/steps+dy*offset,a[1]+depth*(dy*j/steps-dx*offset)]
      if(!area.walkable(xy)||gap(xy,walker)>500||occupied.some(p=>gap(xy,p)<reach(walker,p)))continue
      const mark={x:xy[0],y:xy[1]}
      if(lane.some((to,k)=>k&&distanceToWalk(lane[k-1],to,mark)<radius))continue
      const retreat=detour(area,walker,occupied,start,xy)
      if(!retreat)continue
      const pause=retreat.at(-1)
      const back=area.route(pause,route[0])
      route.splice(0,1,...retreat,...back)
      return pause
    }
  }
}
