// Horizontal distances are measured on the walking plane. Project Z only
// at the boundary with the existing yard, camera and saved positions.
export const depth=2320/Math.hypot(2320,4500)
export const country={x:-224,y:92,radius:320000}
// A cell holds one physical obstacle. Trunks, including cut stumps, leave
// enough space to approach with an axe on every side without a global graph.
export const cellSize=320
export const survey={west:-2800,north:-2180,east:14750,south:2440}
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

function mix(n){
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}

// White pine and cedar favour the ridges. Small groves of birch and
// sugar maple break up the oak on the lower slopes.
function species(x,z,draw){
  const ridge=.5+.29*sin(x*.00087+z*.00112)+.18*cos(z*.0019)
  if(draw<.12+.4*ridge)return 'pine'
  if(draw<.23+.42*ridge)return 'cedar'
  if(draw<.54+.19*ridge)return 'oak'
  return draw<.8+.085*cos(x*.0026-z*.00141)?'maple':'birch'
}
export const forestGirth={pine:.023,cedar:.031,oak:.045,maple:.033,birch:.021}
const heightScale={pine:1.18,cedar:.96,oak:1.07,maple:.94,birch:.9}

// A cell's index, not a render order or a campaign random sequence,
// determines its tree and its persistent harvest key.
export function woodland(i,j){
  const u=i*cellSize,v=j*cellSize
  if(u<survey.east&&u+cellSize>survey.west&&v*depth<survey.south&&(v+cellSize)*depth>survey.north)return
  const seed=Math.imul(i+763,73856093)^Math.imul(j-431,19349663)
  const gap=max(survey.west-u,u-survey.east,survey.north/depth-v,v-survey.south/depth)
  const wild=1-1/(1+max(0,gap)/6500)
  const glade=.5+.28*cos(u*.0012+v*.0009)+.22*sin(v*.0021-u*.0008)
  const density=.08+.24*glade+wild*(.37+.39*glade)
  const rock=mix(seed+4)<.047
  if(!rock&&mix(seed)>density)return
  const kind=species(u,v,mix(seed+5))
  const height=Math.round((315+mix(seed+6)*302+wild*93)*heightScale[kind])
  const radius=Math.round(height*forestGirth[kind])
  const r=rock?68+mix(seed+1)*57:radius+27
  const margin=r+(rock?20:26)
  const x=u+margin+mix(seed+2)*(cellSize-2*margin),z=v+margin+mix(seed+3)*(cellSize-2*margin)
  if(max(abs(x-country.x),abs(z-country.y/depth))>country.radius-margin)return
  const tree=rock?null:{id:'wild:'+i+':'+j+':0',x,y:z*depth,height,radius,kind,
    stump:mix(seed+7)<.28*(1-wild)**4}
  return {x,z,r,seed,rock,density,tree}
}

// Yard coordinates, including the projected north/south axis. Only inspect
// cells intersecting the requested window, even at remote saved positions.
export function forestTrees(left,top,right,bottom){
  const trees=[]
  if(![left,top,right,bottom].every(Number.isFinite))return trees
  const east=Math.floor(right/cellSize),south=Math.floor(bottom/depth/cellSize)
  for(let i=Math.floor(left/cellSize);i<=east;i++){
    for(let j=Math.floor(top/depth/cellSize);j<=south;j++){
      const tree=woodland(i,j)?.tree
      if(tree&&tree.x>=left&&tree.y>=top&&tree.x<=right&&tree.y<=bottom)trees.push(tree)
    }
  }
  return trees
}
