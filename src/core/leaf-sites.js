import {depth} from './country-space.js'
import {treeGrowth} from './timber.js'
import {walkingHeight} from './terrain.js'

const patterns=new Map(),cache=new Map()
const vertical=Math.sqrt(1-depth*depth)
const {cos,sin,floor,imul,fround:f}=Math
const flightLimit=6.1,driftBase=78,driftGain=42,sway=18
let crownSpan=0

// The same small species tables serve all locations. Inputs are ordinary
// numbers in local coordinates, independent of the camera and draw order.
// Each row is x, height, z, span and (for an elm spray) its local rank key.
export function leafSites(id,rows){
  patterns.set(id,rows)
  // Orchard and elm anchors are already world-sized. Forest specimens
  // are 600 units tall and scaled by trunk height plus radial variation.
  const scale=['maple','oak','birch'].includes(id)?1.5:1
  for(const [x,,z] of rows)crownSpan=Math.max(crownSpan,scale*Math.hypot(x,z))
  cache.clear()
}

// A point query must include the same upwind trunks as a wide view.
// Only expand the sides that could have supplied leaves in the last four days.
export function sourceBounds(x,y,radius,intervals){
  let west=0,east=0,north=0,south=0
  for(const front of intervals){
    west=Math.max(west,front[5])
    east=Math.max(east,-front[5])
    north=Math.max(north,front[6])
    south=Math.max(south,-front[6])
  }
  const drift=(driftBase+driftGain)*flightLimit/1000
  const edge=radius+Math.max(400,crownSpan+sway)
  return [x-edge-west*drift,y-(edge+north*drift)*depth,
    x+edge+east*drift,y+(edge+south*drift)*depth]
}

// Match rankOf in leaf-fall.js with exact 32-bit operations. A floating
// point hash can pick a different branch on the CPU and GPU.
export function leafRank(x,y,z,cycle){
  let n=imul(floor(f(x)*4+.5),73856093)^imul(floor(f(y)*4+.5),19349663)^
    imul(floor(f(z)*4+.5),83492791)^floor(f(cycle)*65536)
  n=imul(n^(n>>>16),0x7feb352d)
  n=imul(n^(n>>>15),0x846ca68b)
  return (((n^(n>>>16))&0x7fffff)+.5)/8388608
}
function layout(tree,cycle){
  const id=tree.species||tree.kind==='elm'?tree.id:tree.kind
  const rows=patterns.get(id)
  if(!rows)return
  const key=tree.id+'/'+cycle
  if(cache.has(key))return cache.get(key)
  const outer=tree.id.startsWith('wild:')
  const seed=outer?tree.id.split(':'):null
  const n=outer?imul(+seed[1]+763,73856093)^imul(+seed[2]-431,19349663):0
  const yaw=outer?(imul(n+131,1664525)+1013904223>>>0)/4294967296*2*Math.PI:
    tree.x*.0131+tree.y*.075
  const fixed=!!tree.species||tree.kind==='elm'
  const size=fixed?1:tree.height/600
  const w=size*(outer?1:1+.1*cos(yaw)),d=size*(outer?1:1+.1*sin(yaw))
  const z0=(tree.y+vertical*(fixed?0:tree.altitude??walkingHeight(tree.x,tree.y)))/depth
  const sites=[]
  for(let index=0;index<rows.length;index++){
    const [u,h,v,l,a,b,c]=rows[index]
    const x=fixed?u:w*u*cos(yaw)+d*v*sin(yaw)
    const z=fixed?v:d*v*cos(yaw)-w*u*sin(yaw)
    const hash=tree.species?leafRank(tree.x+x,h,z0+z,cycle):
      tree.kind==='elm'?leafRank(a,b,c,cycle):leafRank(tree.x+u,z0+h,v,cycle)
    sites.push({index,x,h:h*size,z,size:l*size,rank:hash})
  }
  sites.sort((a,b)=>a.rank-b.rank)
  if(cache.size>=90)cache.delete(cache.keys().next().value)
  cache.set(key,sites)
  return sites
}
function lower(sites,value){
  let l=0,r=sites.length
  while(l<r){
    const i=(l+r)>>>1
    if(sites[i].rank<=value)l=i+1
    else r=i
  }
  return l
}

export function releasedBlades(tree,life,state,visit){
  let epoch,sites,i=0,previous
  const sample={timber:life.timber,canopyMoisture:{}}
  for(const [lo,hi,born,cycle,hue,wx,wz,ms,series,bonus] of state.intervals){
    if(cycle!==epoch){
      epoch=cycle
      sites=layout(tree,cycle/65536)
      if(!sites)return
      previous=null
    }
    if(lo!==previous)i=lower(sites,lo/8192)
    previous=hi
    if(i===sites.length||sites[i].rank>hi/8192)continue
    const cut=life.timber?.cuts?.[tree.id]
    // The stump retains fallen leaves from before the axe fell.
    sample.canopyMoisture.hour=floor(born/60)
    sample.canopyMoisture.bonus=bonus/1e6
    const at=ms/1000
    const growth=cut!=null&&born<(life.timber?.planted?.[tree.id]?.at??(cut-1)*1440)?1:
      treeGrowth(sample,floor(born/1440)+1,tree)
    for(;i<sites.length&&sites[i].rank<=hi/8192;i++){
      const p=sites[i],r=p.rank,h=p.h*growth
      if(h<=5)continue
      const duration=Math.min(flightLimit,h/(119+74*(97.74*r%1))+.19)
      const drift=(driftBase+driftGain*r)*duration/1000
      const phase=r*37.9
      const dx=wx*drift+sway*cos(phase),dz=wz*drift+sway*sin(phase)
      const x=tree.x+p.x*growth,y=tree.y+p.z*depth*growth
      const color=Math.max(0,Math.min(1,(hue/1000-r*.72)/.27))
      const flight=state.elapsed-at<duration?{x,y,h,at,duration,phase}:null
      visit({id:tree.id+'/'+series+'/'+p.index,x:x+dx,y:y+dz*depth,born,flight,
        angle:phase*3,size:Math.max(6,p.size*growth),species:tree.species??tree.kind,tone:color*color*(3-2*color)})
    }
  }
}
