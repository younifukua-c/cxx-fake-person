// The static visibility graph contains floor and furniture corners.
// Continuous destinations give the mouse the full floor area between them.
const length=([x,y],[u,v])=>Math.hypot(u-x,(v-y)*1.23)
function edgeDistance(a,b,p){
  const dx=b[0]-a[0],dy=b[1]-a[1]
  const f=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)))
  return [a[0]+f*dx,a[1]+f*dy]
}
function inside(poly,[x,y]){
  let hit=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[u,v]=poly[j]
    if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)hit=!hit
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
      if(Math.abs(cross)<1e-7)continue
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
export function plan(floor,furniture){
  const edges=exposedEdges([floor,...furniture])
  const onEdge=p=>edges.some(([a,b])=>length(p,edgeDistance(a,b,p))<.001)
  const walkable=p=>onEdge(p)||(inside(floor,p)&&!furniture.some(poly=>inside(poly,p)))
  function nearest(p){
    if(walkable(p))return p
    return edges.map(([a,b])=>edgeDistance(a,b,p)).sort((a,b)=>length(a,p)-length(b,p))[0]
  }
  function clear(a,b){
    if(!walkable(a)||!walkable(b))return false
    // Split at every edge crossing, including endpoints and tangencies.
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const ts=[0,1]
    for(const [c,d] of edges){
      const u=c[0]-a[0],v=c[1]-a[1],du=d[0]-c[0],dv=d[1]-c[1]
      const cross=dx*dv-dy*du
      if(Math.abs(cross)<1e-7)continue
      const t=(u*dv-v*du)/cross,s=(u*dy-v*dx)/cross
      if(t>0&&t<1&&s>=-1e-7&&s<=1.0000001)ts.push(t)
    }
    ts.sort((x,y)=>x-y)
    for(let i=1;i<ts.length;i++){
      const t=(ts[i-1]+ts[i])/2
      if(!walkable([a[0]+t*dx,a[1]+t*dy]))return false
    }
    return true
  }
  const corners=[...new Map(edges.flat().map(p=>[p.map(n=>n.toFixed(5)).join(),p])).values()]
  const links=corners.map(a=>corners.map(b=>clear(a,b)?length(a,b):Infinity))
  function route(from,to,avoid){
    const start=nearest(from),goal=nearest(to)
    // Add temporary waypoints for this walk. A pedestrian never changes
    // the floor boundary, the requested destination or the shared graph.
    const visible=(a,b)=>(!avoid||avoid.clear(a,b))&&clear(a,b)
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
        if(cached===Infinity||avoid&&!avoid.clear(a,b))continue
        const step=cached??(clear(a,b)?length(a,b):Infinity)
        if(cost[best]+step<cost[j]){
          cost[j]=cost[best]+step
          prev[j]=best
        }
      }
    }
    const path=[]
    for(let i=n;i!==-1;i=prev[i])path.unshift(nodes[i])
    return path
  }
  return {walkable,route,nearest,clear}
}
