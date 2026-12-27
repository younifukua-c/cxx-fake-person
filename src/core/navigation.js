// The static visibility graph contains floor and furniture corners.
// Continuous destinations give the mouse the full floor area between them.
const length=([x,y],[u,v])=>Math.hypot(u-x,(v-y)*1.23)
const edgeTolerance=.001
const crossingTolerance=1e-7
const contains=(box,p)=>p[0]>=box.left&&p[0]<=box.right&&p[1]>=box.top&&p[1]<=box.bottom
function edgeDistance(a,b,p){
  const dx=b[0]-a[0],dy=b[1]-a[1]
  const f=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)))
  return [a[0]+f*dx,a[1]+f*dy]
}
function inside(poly,[x,y]){
  let hit=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j]
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit
  }
  return hit
}
// Clip clearance boundaries against each other and the floor. Overlapping
// pieces of furniture have no walkable seam or selectable interior corner.
function exposedEdges(polygons){
  const all=polygons.flatMap(poly=>poly.map((a,i)=>({a,b:poly[(i+1)%poly.length],poly})))
  const edges=[]
  for(const {a,b,poly} of all){
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const point=t=>[a[0]+t*dx,a[1]+t*dy]
    const cuts=[0,1]
    for(const {a:c,b:d,poly:other} of all){
      if(poly===other)continue
      const u=c[0]-a[0],v=c[1]-a[1],du=d[0]-c[0],dv=d[1]-c[1]
      const cross=dx*dv-dy*du
      if(Math.abs(cross)<crossingTolerance)continue
      const t=(u*dv-v*du)/cross,s=(u*dy-v*dx)/cross
      if(t>0&&t<1&&s>=0&&s<=1)cuts.push(t)
    }
    cuts.sort((x,y)=>x-y)
    for(let i=1;i<cuts.length;i++){
      if(cuts[i]-cuts[i-1]<1e-7)continue
      const mid=point((cuts[i-1]+cuts[i])/2)
      if(polygons.every((p,j)=>p===poly||inside(p,mid)===(j===0))){
        edges.push([point(cuts[i-1]),point(cuts[i])])
      }
    }
  }
  return edges
}
// Direct moves such as climbing only need the actual edges, not a second
// visibility graph of every possible route around them.
export function floorClearance(floor,furniture){
  const edges=exposedEdges([floor,...furniture])
  // Bounds include both the foot clearance tolerance and the extension
  // accepted by the segment intersection test at either end of a long edge.
  const segments=edges.map(([a,b])=>{
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const pad=edgeTolerance+crossingTolerance*Math.max(Math.abs(dx),Math.abs(dy))
    return {a,b,dx,dy,left:Math.min(a[0],b[0])-pad,right:Math.max(a[0],b[0])+pad,
      top:Math.min(a[1],b[1])-pad,bottom:Math.max(a[1],b[1])+pad}
  })
  const obstacles=furniture.map(poly=>{
    const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1])
    return {poly,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)}
  })
  function walkable(p){
    if(inside(floor,p)&&!obstacles.some(o=>contains(o,p)&&inside(o.poly,p)))return true
    for(const e of segments){
      if(contains(e,p)&&length(p,edgeDistance(e.a,e.b,p))<edgeTolerance)return true
    }
    return false
  }
  function nearest(p){
    if(walkable(p))return p
    let best,distance=Infinity
    for(const [a,b] of edges){
      const point=edgeDistance(a,b,p),d=length(point,p)
      if(d<distance){best=point;distance=d}
    }
    return best
  }
  function clear(a,b){
    return walkable(a)&&walkable(b)&&between(a,b)
  }
  // Route endpoints are already snapped to the floor. Static corners
  // are on exposed edges and temporary waypoints are filtered below.
  function between(a,b){
    // Split at every edge crossing, including endpoints and tangencies.
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const left=Math.min(a[0],b[0]),right=Math.max(a[0],b[0])
    const top=Math.min(a[1],b[1]),bottom=Math.max(a[1],b[1])
    const ts=[0,1]
    for(const e of segments){
      if(right<e.left||left>e.right||bottom<e.top||top>e.bottom)continue
      const u=e.a[0]-a[0],v=e.a[1]-a[1],cross=dx*e.dy-dy*e.dx
      if(Math.abs(cross)<crossingTolerance)continue
      const t=(u*e.dy-v*e.dx)/cross,s=(u*dy-v*dx)/cross
      if(t>0&&t<1&&s>=-crossingTolerance&&s<=1+crossingTolerance)ts.push(t)
    }
    ts.sort((x,y)=>x-y)
    for(let i=1;i<ts.length;i++){
      const t=(ts[i-1]+ts[i])/2
      if(!walkable([a[0]+t*dx,a[1]+t*dy]))return false
    }
    return true
  }
  return {edges,walkable,nearest,between,clear}
}
export function plan(floor,furniture){
  const {edges,walkable,nearest,between,clear}=floorClearance(floor,furniture)
  const corners=[...new Map(edges.flat().map(p=>[p.map(n=>n.toFixed(5)).join(),p])).values()]
  const links=corners.map(a=>corners.map(b=>between(a,b)?length(a,b):Infinity))
  function route(from,to,avoid){
    const start=nearest(from),goal=nearest(to)
    // Add temporary waypoints for this walk. A pedestrian never changes
    // the floor boundary, the requested destination or the shared graph.
    const visible=(a,b)=>(!avoid||avoid.clear(a,b))&&between(a,b)
    if(visible(start,goal))return [goal]
    const nodes=avoid?[...corners,...avoid.corners.filter(walkable),goal]:[...corners,goal]
    const n=nodes.length-1
    const cost=nodes.map(p=>visible(start,p)?length(start,p):Infinity)
    const prev=nodes.map(()=>-1),done=new Set()
    while(done.size<nodes.length){
      let best=-1
      for(let i=0;i<nodes.length;i++){
        if(!done.has(i)&&(best<0||cost[i]<cost[best]))best=i
      }
      if(!Number.isFinite(cost[best]))return avoid?null:[start]
      if(best===n)break
      done.add(best)
      for(let j=0;j<=n;j++){
        if(done.has(j)||cost[best]>=cost[j])continue
        const a=nodes[best],b=nodes[j]
        const cached=links[best]?.[j]
        // Even a direct line cannot improve a shorter path. Avoid a full
        // collision test for each such pair of pedestrian waypoints.
        const candidate=cost[best]+(cached??length(a,b))
        if(candidate>=cost[j])continue
        if(avoid&&!avoid.clear(a,b))continue
        if(cached==null&&!between(a,b))continue
        cost[j]=candidate
        prev[j]=best
      }
    }
    const path=[]
    for(let i=n;i!==-1;i=prev[i])path.unshift(nodes[i])
    return path
  }
  return {walkable,route,nearest,clear}
}
