import {plan} from './navigation.js'
import {country,cellSize,depth,fork,survey,woodland} from './country-space.js'

const {x,y,radius}=country
const {west,east,north,south}=survey
// The previous woodland was closer to the house. A save made on that
// strip belongs outside the fence even if the new cart road is nearer.
const formerSurvey={west:-1710,north:-966,south:2290}
const outer=plan([[x-radius,y-radius*depth],[x+radius,y-radius*depth],
  [x+radius,y+radius*depth],[x-radius,y+radius*depth]],[
  [[west,north],[east,north],[east,south],[1630,south],[1610,fork[1]],
    [1510,fork[1]],[1440,south],[west,south]]
])

// Work in one reusable, normalized clearing. No world-sized visibility graph.
const grove=plan([[-12,-12],[12,-12],[12,12],[-12,12]],[
  [[-1,-.44],[-.44,-1],[.44,-1],[1,-.44],[1,.44],[.44,1],[-.44,1],[-1,.44]]
])
const local=([x,y],g)=>[(x-g.x)/g.r,(y/depth-g.z)/g.r]
const world=([x,z],g)=>[g.x+x*g.r,(g.z+z*g.r)*depth]
const cell=n=>Math.floor(n/cellSize)
const island=([x,y])=>woodland(cell(x),cell(y/depth))
function free(p){
  const g=island(p)
  return !g||grove.walkable(local(p,g))
}
function outsidePoint(p){
  const q=outer.nearest(p),g=island(q)
  return !g||grove.walkable(local(q,g))?q:world(grove.nearest(local(q,g)),g)
}

// Visit only cells intersected by this segment. The entrance and exit are
// clear of tree roots; detours stay entirely inside their own cell.
function segment(a,b,path){
  const dx=b[0]-a[0],dz=(b[1]-a[1])/depth
  let i=cell(a[0]),j=cell(a[1]/depth),start=0
  const sx=Math.sign(dx),sz=Math.sign(dz)
  const position=t=>[a[0]+dx*t,a[1]+dz*depth*t]
  while(start<1){
    const tx=dx?((i+(sx>0?1:0))*cellSize-a[0])/dx:Infinity
    const tz=dz?((j+(sz>0?1:0))*cellSize-a[1]/depth)/dz:Infinity
    const end=Math.min(1,tx,tz)
    const g=woodland(i,j)
    if(g&&end>start){
      const enter=position(start),exit=position(end)
      const s=local(enter,g),t=local(exit,g)
      if(!grove.clear(s,t)){
        if(!path)return false
        if(start>0)path.push(enter)
        const around=grove.route(s,t)
        for(const point of around.slice(0,-1))path.push(world(point,g))
        if(end<1)path.push(exit)
      }
    }
    if(tx<=tz)i+=sx
    if(tz<=tx)j+=sz
    start=end
  }
  if(path)path.push(b)
  return true
}

// Keep every original gate, river and furniture constraint. The one junction
// is on the public side of the gate, beyond both registration lanes.
export function withCountry(farm){
  const outside=p=>outer.walkable(p)&&free(p)
  const walkable=p=>farm.walkable(p)||outside(p)
  function nearest(p){
    if(walkable(p))return p
    const f=farm.nearest(p),g=outsidePoint(p)
    const distance=([u,v])=>Math.hypot(u-p[0],(v-p[1])/depth)
    return distance(f)<=distance(g)?f:g
  }
  function restoredPoint(p,legacy=false){
    const [u,v]=p
    if(legacy&&(u<formerSurvey.west||v<formerSurvey.north||v>formerSurvey.south))return outsidePoint(p)
    return nearest(p)
  }
  function clear(a,b){
    return farm.clear(a,b)||outer.clear(a,b)&&segment(a,b)
  }
  function route(from,to,avoid){
    const a=nearest(from),b=nearest(to)
    const insideA=farm.walkable(a),insideB=farm.walkable(b)
    if(insideA&&insideB)return farm.route(a,b,avoid)
    const path=insideA?farm.route(a,fork,avoid):[]
    const start=insideA?fork:a,end=insideB?fork:b
    const steps=outer.route(start,end,avoid)
    if(!path||!steps)return null
    let previous=start
    for(const step of steps){
      segment(previous,step,path)
      previous=step
    }
    if(insideB){
      const rest=farm.route(fork,b,avoid)
      if(!rest)return null
      path.push(...rest)
    }
    if(avoid&&path.some((p,i)=>!avoid.clear(i?path[i-1]:a,p)))return null
    return path
  }
  return {walkable,nearest,restoredPoint,clear,route}
}
