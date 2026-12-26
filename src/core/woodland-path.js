import {depth} from './country-space.js'
import {estateTrees,nearby} from './woodland.js'

// Static walls and furniture keep their visibility graph. Resolve only
// the trunks touched by a segment, in the same metric as the axe swing.
const margin=Math.max(...estateTrees.map(t=>t.clearance))
const circle=Math.PI*2
const at=(tree,r,a)=>[tree.x+r*Math.cos(a),tree.y+depth*r*Math.sin(a)]
function across(a,b){
  return nearby(Math.min(a[0],b[0])-margin,Math.min(a[1],b[1])-margin*depth,
    Math.max(a[0],b[0])+margin,Math.max(a[1],b[1])+margin*depth)
}
function hit(a,b,tree){
  const x=tree.x-a[0],z=(tree.y-a[1])/depth
  const u=b[0]-a[0],v=(b[1]-a[1])/depth
  const t=Math.min(1,Math.max(0,(x*u+z*v)/(u*u+v*v||1)))
  return (x-u*t)**2+(z-v*t)**2<(tree.clearance-.001)**2
}
const blocked=p=>across(p,p).find(t=>hit(p,p,t))

// Intersect the original line with the clearance circle. The vertices of
// this short arc lie at the intersections of successive tangents, so every
// chord clears the trunk, including when the goal is right on its edge.
function detour(a,b,tree,valid){
  const dx=b[0]-a[0],dz=(b[1]-a[1])/depth
  const length=Math.hypot(dx,dz),r=tree.clearance
  const distance=((tree.x-a[0])*dz-(tree.y-a[1])/depth*dx)/length
  const angle=Math.atan2(dz,dx)-Math.PI/2
  const half=Math.acos(Math.max(-1,Math.min(1,-distance/r)))
  for(const sweep of [half*2,half*2-circle].sort((x,y)=>Math.abs(x)-Math.abs(y))){
    const n=Math.ceil(Math.abs(sweep)/(Math.PI/4)),step=sweep/n
    const path=[at(tree,r,angle-half)]
    for(let i=0;i<n;i++)path.push(at(tree,r/Math.cos(step/2),angle-half+(i+.5)*step))
    path.push(at(tree,r,angle+half))
    if(path.every((p,i)=>!i||valid(path[i-1],p)))return path
  }
}

export function withTrunks(farm){
  const walkable=p=>farm.walkable(p)&&!blocked(p)
  const clear=(a,b)=>farm.clear(a,b)&&!across(a,b).some(t=>hit(a,b,t))
  function nearest(p){
    const q=farm.nearest(p),tree=blocked(q)
    if(!tree)return q
    const angle=Math.atan2((q[1]-tree.y)/depth,q[0]-tree.x)
    for(let i=0;i<16;i++){
      const candidate=at(tree,tree.clearance,angle+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8)
      if(walkable(candidate))return candidate
    }
    return q
  }
  function route(from,to,avoid){
    const a=nearest(from),b=nearest(to)
    // A pedestrian's temporary sidestep may land in a neighbouring trunk.
    // Keep those points out of the wall graph before constructing tangents.
    const base=farm.route(a,b,avoid&&{clear:avoid.clear,corners:avoid.corners.filter(p=>!blocked(p))})
    if(!base)return null
    const valid=(u,v)=>clear(u,v)&&(!avoid||avoid.clear(u,v))
    const path=[]
    let start=a
    for(const end of base){
      const hits=across(start,end).filter(t=>hit(start,end,t))
      if(hits.length){
        const along=t=>(t.x-start[0])*(end[0]-start[0])+(t.y-start[1])*(end[1]-start[1])/(depth*depth)
        hits.sort((x,y)=>along(x)-along(y))
        const bends=[]
        for(const tree of hits){
          const around=detour(start,end,tree,valid)
          if(!around)return avoid?null:[a]
          bends.push(...around)
        }
        // Merge adjacent tangent legs whenever they have direct sight.
        let last=start
        for(let i=0;i<bends.length;i++){
          if(valid(last,bends[i+1]??end))continue
          last=bends[i]
          path.push(last)
        }
      }
      path.push(end)
      start=end
    }
    return path
  }
  return {walkable,nearest,clear,route}
}
