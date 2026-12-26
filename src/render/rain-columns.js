import * as T from '/three/three.module.js'
import {depth,vertical} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {elevation,altitude,ridgeGrid,trailGrid} from '../core/terrain.js'
import {valleyOffset} from '../core/valley-space.js'
import {countryHeight,survey} from '../core/country-space.js'

// A column intersects the world along (x - drift*y, y, z). Project the
// mesh along this ray. No extra camera, texture readback or shadow mask.
export const drift=.055
export const surface={soil:0,pool:1,mud:2,roof:3,leaf:4,house:5,coat:6,umbrella:7}
const cell=36,cols=72,rows=164,count=cols*rows
export const rainGrid={cell,cols,rows}
const address=(i,j)=>i*65536+j
const wrap=(i,n)=>(i%n+n)%n
const slot=(i,j)=>wrap(i,cols)+wrap(j,rows)*cols
function throughfall(i,j){
  const key=Math.imul(i,73856093)^Math.imul(j,19349663)
  return (Math.imul(key^(key>>>16),0x45d9f3b)>>>0)/4294967296
}
const rng=noise(2101),u=new Float32Array(count),v=new Float32Array(count)
const order=Uint16Array.from({length:count},(_,i)=>i)
const reverse=new Uint16Array(count)
const seeds=new Float32Array(count*4)
for(let i=0;i<count;i++){
  const k=Math.floor(rng()*(i+1))
  order[i]=order[k];order[k]=i
  u[i]=rng()*cell;v[i]=rng()*cell
  seeds[4*i+2]=rng();seeds[4*i+3]=.71+.58*rng()
}
for(let k=0;k<count;k++)reverse[order[k]]=k

// Sparse strike points. A triangle's projected area, not its bounding
// box, decides which rays stop at its sloping surface.
export function rainSurface(slope=drift){
  const hits=new Map()
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  function record(i,j,y,type){
    const key=address(i,j),prev=hits.get(key)
    if(!prev||y>prev.y)hits.set(key,{y,type})
  }
  function triangle(type){
    const ax=a.x+a.y*slope,bx=b.x+b.y*slope,cx=c.x+c.y*slope
    const ab=bx-ax,ac=cx-ax,dz=b.z-a.z,ez=c.z-a.z
    const det=ab*ez-ac*dz
    if(Math.abs(det)<.0001)return
    const right=Math.floor(Math.max(ax,bx,cx)/cell),back=Math.floor(Math.max(a.z,b.z,c.z)/cell)
    for(let j=Math.floor(Math.min(a.z,b.z,c.z)/cell);j<=back;j++){
      for(let i=Math.floor(Math.min(ax,bx,cx)/cell);i<=right;i++){
        const k=slot(i,j),x=i*cell+u[k]-ax,z=j*cell+v[k]-a.z
        const r=(x*ez-z*ac)/det,s=(ab*z-dz*x)/det
        if(r>=0&&s>=0&&r+s<=1)record(i,j,a.y+r*(b.y-a.y)+s*(c.y-a.y),type)
      }
    }
  }
  function mesh(geometry,matrix,type,minimum=-Infinity){
    const index=geometry.index?.array,p=geometry.attributes.position,n=index?.length??p.count
    for(let k=0;k<n;k+=3){
      a.fromBufferAttribute(p,index?index[k]:k).applyMatrix4(matrix)
      b.fromBufferAttribute(p,index?index[k+1]:k+1).applyMatrix4(matrix)
      c.fromBufferAttribute(p,index?index[k+2]:k+2).applyMatrix4(matrix)
      if(Math.max(a.y,b.y,c.y)>minimum)triangle(type)
    }
  }
  // Cluster the shoot tips into the cells each canopy actually occupies.
  // The gaps between branches admit throughfall.
  function foliage(geometry,matrix){
    const sites=geometry.userData.rainSites
    const p=sites??geometry.attributes.position
    for(let k=0;k<p.count;k+=sites?1:3){
      a.fromBufferAttribute(p,k).applyMatrix4(matrix)
      const x=a.x+slope*a.y,i=Math.floor(x/cell),j=Math.floor(a.z/cell),n=slot(i,j)
      if((i*cell+u[n]-x)**2+(j*cell+v[n]-a.z)**2<165)record(i,j,a.y,surface.leaf)
    }
  }
  return {hits,mesh,foliage}
}

function terrain(x,z,slope){
  const y=z*depth
  if(x<survey.west||x>survey.east||y<survey.north||y>survey.south){
    let h=countryHeight(x,z)
    for(let i=0;i<3;i++)h=countryHeight(x-h*slope,z-h*vertical/depth)
    return h
  }
  const dx=x-valleyOffset
  if(dx>ridgeGrid.west&&dx<ridgeGrid.east&&y>ridgeGrid.north&&y<ridgeGrid.south)
    return elevation(dx-elevation(dx,y)*slope,y)
  if(x>trailGrid.west&&x<trailGrid.east&&y>trailGrid.north&&y<trailGrid.south)
    return altitude(x-altitude(x,y)*slope,y)
  return -3
}

// Every pass uses the same phase, including drizzle when only a shuffled
// prefix of the pool is drawn. Only a full-tile wrap can move a column.
export function rainColumns(sample,slope=drift){
  const rays=new T.InstancedBufferAttribute(seeds.slice(),4).setUsage(T.DynamicDrawUsage)
  const landings=new T.InstancedBufferAttribute(new Float32Array(count*2),2).setUsage(T.DynamicDrawUsage)
  const ground=new Float32Array(count*2)
  let left,north,lastVersion
  function update(x,z,receivers,version){
    const i0=8*Math.round(x/(8*cell))-cols/2,j0=8*Math.round(z/(8*cell))-rows/2+41
    if(left===i0&&north===j0&&lastVersion===version)return
    const moved=left!==i0||north!==j0
    for(let k=0;k<count;k++){
      const n=order[k],i=i0+wrap(n%cols-i0,cols),j=j0+wrap(Math.floor(n/cols)-j0,rows)
      const key=address(i,j)
      // Outside the new strip, terrain and path channels do not change.
      // Growth or cutting a tree only invalidates the receiver layers.
      if(left===undefined||i<left||i>=left+cols||j<north||j>=north+rows){
        const x=i*cell+u[n],z=j*cell+v[n]
        let h=terrain(x,z,slope),type=surface.soil
        if(x>=0&&x<4200&&z>=-500&&z<=2020){
          const track=sample(x,z)
          if(h<=(track.y??0)+1){
            h=track.y??0
            if(track.path>.44&&track.pool>.17)type=surface.pool
            else if(track.path>.29)type=surface.mud
          }
        }
        rays.setXY(k,x,z)
        ground[2*k]=h
        ground[2*k+1]=type
      }else if(lastVersion===version)continue
      let h=ground[2*k],type=ground[2*k+1]
      for(const map of receivers){
        const hit=map.hits.get(key)
        if(!hit||hit.y<h)continue
        // A thinning crown exposes whatever is below. The ray retains
        // its threshold across movement, reloading and array reordering.
        if(map.loss&&throughfall(i,j)<map.loss)continue
        h=hit.y;type=hit.type
      }
      landings.setXY(k,h,type)
    }
    left=i0;north=j0;lastVersion=version
    if(moved)rays.needsUpdate=true
    landings.needsUpdate=true
  }
  function near(x,z,r,fn){
    const right=Math.min(left+cols-1,Math.floor((x+r)/cell))
    const south=Math.min(north+rows-1,Math.floor((z+r)/cell))
    for(let j=Math.max(north,Math.floor((z-r)/cell));j<=south;j++){
      for(let i=Math.max(left,Math.floor((x-r)/cell));i<=right;i++)fn(reverse[slot(i,j)])
    }
  }
  return {rays,landings,update,near,slope}
}
