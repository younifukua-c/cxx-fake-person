// Horizontal distances are measured on the walking plane. Project Z only
// at the boundary with the existing yard, camera and saved positions.
export const depth=2320/Math.hypot(2320,4500)
export const country={x:-224,y:92,radius:320000}
export const cellSize=640
export const survey={west:-1710,north:-966,east:14750,south:2290}
export const fork=[1560,1008]
const {sin,cos,abs,max,min}=Math
const smooth=d=>{
  const t=min(1,max(0,d))
  return t*t*(3-2*t)
}

// Fade down beneath the existing surveyed farm, bridge and riverbed.
// The original terrain keeps its own elevations and prop contacts.
export function countryHeight(x,z){
  const y=z*depth
  const gap=max(survey.west-x,x-survey.east,(survey.north-y)/depth,(y-survey.south)/depth)
  const edge=smooth((gap+345)/760)
  const relief=84*sin(x*.00081+z*.00023)*cos(z*.00074)+
    32*cos(x*.00144-z*.0012)+12*sin(z*.0042)*sin(x*.0038)
  const bed=smooth((x-11000)/550)*smooth((14550-x)/480)*
    smooth((y+962)/395)*smooth((2290-y)/380)
  return -8-186*bed+(relief+10)*edge
}

// One consistent survey for the renderer, collision and pathfinding.
// The clear margin of every cell joins its neighbours, even at the edge.
export function woodland(i,j){
  const x=i*cellSize,z=j*cellSize
  if(x<survey.east&&x+cellSize>survey.west&&z*depth<survey.south&&(z+cellSize)*depth>survey.north)return
  const seed=Math.imul(i+763,73856093)^Math.imul(j-431,19349663)
  const mix=n=>{
    n=Math.imul(n^(n>>>16),0x7feb352d)
    n=Math.imul(n^(n>>>15),0x846ca68b)
    return ((n^(n>>>16))>>>0)/4294967296
  }
  const density=.52+.25*cos(x*.00064+z*.00037)+.22*sin(z*.00117-x*.00031)
  if(mix(seed)>.41+.59*density)return
  const r=82+76*density+mix(seed+1)*69
  const margin=cellSize-2*(r+44)
  return {x:x+r+44+mix(seed+2)*margin,z:z+r+44+mix(seed+3)*margin,
    r,seed,rock:mix(seed+4)<.19,density}
}
