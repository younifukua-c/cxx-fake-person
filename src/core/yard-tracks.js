import {depth} from './country-space.js'
import {atBarn,atPen} from './estate-layout.js'

const {sin,cos}=Math
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
function smoothstep(x,l,h){
  const t=clamp((x-l)/(h-l),0,1)
  return t*t*(3-2*t)
}
// Centre lines in yard coordinates. The last value is the width worn
// either side of a route, measured in the unprojected walking plane.
const walks=[
  [[449,394,138],[483,493,161],[643,505,157],[824,478,182],[1024,456,141],
    [1189,497,116],[1354,640,128],[1542,811,93]],
  [[643,505,112],[696,392,99],[755,281,70]],
  [[824,478,126],[966,383,111],[1130,295,106],[1305,233,113],[1575,201,127],
    [1940,219,114],[2150,222,119],[2420,200,115],[2650,150,136],
    [...atBarn(0,210),181],[...atBarn(0,6),158]],
  [[2650,150,94],[2915,149,110],[3215,197,99],[3410,247,89],[3655,268,80],
    [...atPen(-70,219),87]],
  [[1024,456,104],[1030,584,77],[1164,606,78]],
  [[483,493,95],[337,544,74],[179,574,68],[67,580,58]],
  [[536,506,92],[489,598,77],[419,660,61]]
]
const tracks=walks.flatMap(points=>points.slice(1).map(([u,v,s],i)=>{
  const [x,y,r]=points[i],dx=u-x,dz=(v-y)/depth
  return {x,z:y/depth,dx,dz,r,dr:s-r,lengthSq:dx*dx+dz*dz}
}))
export function routeEdge(x,z){
  let edge=-Infinity
  for(const t of tracks){
    const u=x-t.x,v=z-t.z,f=clamp((u*t.dx+v*t.dz)/t.lengthSq,0,1)
    const dx=u-f*t.dx,dz=v-f*t.dz
    edge=Math.max(edge,t.r+t.dr*f-Math.sqrt(dx*dx+dz*dz))
  }
  return edge
}

export function trackWear(x,z){
  const edge=routeEdge(x,z)
  const swell=sin(.019*x+.012*z)*cos(.017*z-.009*x)
  const ripple=sin(.056*x-.021*z)*cos(.068*z+.034*x)
  const fringe=28*swell+16*ripple+7*sin(.14*x+.08*z)
  // Beyond the well a cart wears two wheel runs into the farm track.
  // Keep the loading apron and the crossing at the fork well compacted.
  const lane=smoothstep(x,1090,1580)*(1-smoothstep(x,2360,2660))
  const rut=lane*smoothstep(edge,45,102)
  const traffic=smoothstep(edge+fringe-rut*108,-60,72)
  const hollow=.48+.29*swell+.15*ripple+.14*sin(.033*x+.047*z)
  return {traffic,hollow}
}

// The track mesh is centred at (2100,760), with a sample every 12 units.
// Match its nearest vertex and float32 wear channel without needing a mesh.
export function pathAt(x,z){
  if(x<0||x>4200||z< -500||z>2020)return 0
  return Math.fround(trackWear(Math.round(x/12)*12,Math.round((z+500)/12)*12-500).traffic)
}
