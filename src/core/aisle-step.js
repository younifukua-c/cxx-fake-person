import {depth} from './country-space.js'
import {feet,walkY} from './walk-plane.js'
import {centimeters} from './home-scale.js'
import {nearPassage} from './passage-stride.js'

// The clearance polygons already include the torso. Only look for a step
// within reach of the current bearing, not a route to another room.
const stride=centimeters(74),sidestep=centimeters(38)

// A gap between two pieces of furniture can start to one side of the
// walker. Follow it only as far as the opening, never around the far side
// of a wall. Doors have their own alignment and occupancy rules.
function slot(p,area,start,at,local){
  if(nearPassage(p))return
  const reach=centimeters(128),width=centimeters(84)
  const path=area.route(start,at(reach,0))
  if(path.length<2||path.length>6)return
  let high=0
  for(const point of path.slice(0,-1)){
    const [d,w]=local(point)
    if(Math.abs(w)>width||d<high-centimeters(18)||d>reach)return
    high=Math.max(high,d)
    if(d<centimeters(16)||area.walkable(at(d,w+sidestep))||area.walkable(at(d,w-sidestep)))continue
    const exit=at(d+sidestep,w)
    if(area.clear(point,exit))return exit
  }
}
export function aisleStep(p,area,x,z,straight){
  const start=[p.x,p.y],foot=feet(p)
  function at(d,w){
    const u=p.x+x*d-z*w
    return [u,walkY(u,foot+(z*d+x*w)*depth,'hall')]
  }
  function local([u,v]){
    const dx=u-p.x,dz=(feet({x:u,y:v,zone:'hall'})-foot)/depth
    return [x*dx+z*dz,x*dz-z*dx]
  }
  const travel=straight?local(straight)[0]:0
  if(travel>stride*.8)return straight

  // Reach past a chair leg or the end of a partition before braking.
  // Prefer the smallest correction. Only accept short paths whose steps
  // never retreat or lead through another obstacle on the way.
  let bend
  for(const shift of [0,.33,-.33,.66,-.66,1,-1]){
    const goal=at(stride,sidestep*shift)
    if(!area.walkable(goal))continue
    // There must be space to resume the original bearing. Otherwise each
    // successive step could lead the player around an entire counter.
    const beyond=stride+centimeters(32)
    if(!area.clear(goal,at(beyond,sidestep*shift))){
      const side=Math.sign(shift)
      // A narrow passage may itself be angled (e.g. between two seats).
      if(!side||area.walkable(at(stride,sidestep*(shift+side)))||
        !area.clear(goal,at(beyond,sidestep*shift+side*centimeters(12))))continue
    }
    if(area.clear(start,goal))return goal
    bend??=goal
  }
  if(bend){
    const path=area.route(start,bend)
    let last=0,length=0,side=0
    if(path.length<=4&&path.every(point=>{
      const [d,w]=local(point)
      if(d<last-2||Math.abs(w)>sidestep+.01)return false
      length+=Math.hypot(d-last,w-side)
      last=d;side=w
      return true
    })&&last>stride-1&&length<stride*1.55)return bend
  }

  const gap=slot(p,area,start,at,local)
  if(gap)return gap

  // Keep the component along an angled wall. The floor is projected, so
  // measure the resulting step in metres before accepting it.
  for(const reach of [stride,stride*.5,stride*.25]){
    const point=area.nearest(at(travel+reach,0))
    const [d,w]=local(point)
    const distance=Math.hypot(d-travel,w)
    if(d-travel>2&&distance<reach*1.25&&d-travel>distance*.75&&area.clear(start,point))return point
  }
  return straight
}
