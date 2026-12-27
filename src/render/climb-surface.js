import {cellSize,depth,woodland} from '../core/country-space.js'
import {farmTrees} from '../core/estate-layout.js'
import {groundDepth,walkingHeight} from '../core/terrain.js'
import {noise} from './garden-craft.js'

// One immutable cross section per mesh family, irrespective of forest size.
// The renderer supplies its own curved centreline and radii at creation.
const stems=new Map(),frames=new WeakMap()
export function registerStem(key,path,radii,height,yScale=1){
  stems.set(key,{height,points:path.map(({x,y,z},i)=>({x,y:y*yScale,z,r:radii[i]}))})
}

export const groveYaw=t=>t.x*.0131+t.y*.075
export const countryTints=seed=>{
  const rand=noise(seed+131)
  return {yaw:rand()*2*Math.PI,color:[0xc9dac4,0xffe2b7,0xfcfbef,0xd7e6da][Math.floor(rand()*4)]}
}

function axes(c,stem){
  const t=c.tree
  let yaw=0,x=1,z=1
  if(t.elm!=null)yaw=farmTrees[t.elm].yaw
  else if(t.id.startsWith('wild:')){
    const cell=woodland(Math.floor(t.x/cellSize),Math.floor(t.y/depth/cellSize))
    if(cell)yaw=countryTints(cell.seed).yaw
  }else if(!t.fruit){
    yaw=groveYaw(t)
    x+=.1*Math.cos(yaw)
    z+=.1*Math.sin(yaw)
  }
  const scale=(c.growth??1)*t.height/stem.height
  return {scale,x:x*scale,z:z*scale,sin:Math.sin(yaw),cos:Math.cos(yaw)}
}

// Resolve a horizontal slice in the standing character's local frame.
// Growth scales the centreline as well as its girth.
export function stemAt(c,p,level){
  const t=c.tree
  const stem=stems.get(t.elm!=null?'elm'+t.elm:t.fruit?t.id:t.kind)
  if(!stem)return {side:0,forward:c.radius,r:t.radius??17}
  if(!frames.has(c))frames.set(c,axes(c,stem))
  const f=frames.get(c),path=stem.points
  const h=(level+c.lift+walkingHeight(p.x,p.y)-walkingHeight(t.x,t.y))/f.scale
  let i=1
  while(i<path.length-1&&path[i].y<h)i++
  const a=path[i-1],b=path[i],u=Math.max(0,Math.min(1,(h-a.y)/(b.y-a.y)))
  const x=(a.x+(b.x-a.x)*u)*f.x,z=(a.z+(b.z-a.z)*u)*f.z
  const dx=t.x-p.x+x*f.cos+z*f.sin,dz=groundDepth(t)-groundDepth(p)+z*f.cos-x*f.sin
  const cos=Math.cos(p.heading),sin=Math.sin(p.heading)
  const r=(a.r+(b.r-a.r)*u)*(f.x+f.z)*.5
  return {side:dx*sin-dz*cos,forward:dx*cos+dz*sin,r}
}
