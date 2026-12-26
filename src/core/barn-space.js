import {atBarn,hayBarn} from './estate-layout.js'
import {depth} from './country-space.js'

// Use the same rotated, full-length axes as the timber frame. The ground
// coordinate is already foreshortened, but the height of a prop is not.
const c=Math.cos(hayBarn.yaw),s=Math.sin(hayBarn.yaw)
const vertical=Math.sqrt(1-depth*depth)
export function barnLocal(x,y){
  const dx=x-hayBarn.x,dz=(y-hayBarn.y)/depth
  return [c*dx-s*dz,s*dx+c*dz]
}
export function inBarn(x,y){
  const [u,z]=barnLocal(x,y)
  return Math.abs(u)<hayBarn.width/2&&z<0&&z>-hayBarn.length
}
export function barnCut(x,y){
  const [u,z]=barnLocal(x,y)
  return z<50&&z>-hayBarn.length&&Math.abs(u)<(z<0?hayBarn.width/2:170)
}
export function barnPoint(u,z,h){
  const [x,y]=atBarn(u,z)
  return [x,y-h*vertical]
}

export const hayloft={height:365,edge:-746,ladder:-646,span:88,rungs:14}
export const loftLanding=atBarn(0,-808)
export const hayRacks={
  floor:{x:-190,z:-150,base:0},
  loft:{x:-110,z:-930,base:hayloft.height}
}
export const bundleHeight=index=>76+27*index
// Guard posts stand beyond the sliding handles (z=38).
export const barnSwitch={offset:hayBarn.opening/2+12,z:51,depth:18,height:126}
function station(u,z,x,w,h,height=0){
  return {at:atBarn(u,z),iconAt:barnPoint(x,w,h),face:Math.atan2(w-z,x-u)-hayBarn.yaw,height}
}
function atRack({x,z,base}){
  return station(x+67,z,x,z,base+bundleHeight(1),base)
}
export const barnStops={
  entry:station(0,-145,0,-225,0),
  straw:atRack(hayRacks.floor),
  grain:station(123,-158,282,-154,88),
  wood:station(-158,-392,-292,-392,89),
  fieldaxe:station(175,-354,292,-354,94),
  stores:station(-158,-590,-288,-598,122),
  parcel:station(168,-570,290,-571,112),
  ladder:station(0,-610,0,(hayloft.edge+hayloft.ladder)/2,hayloft.height/2),
  loft:atRack(hayRacks.loft)
}

const zones={straw:[60,85],grain:[87,66],wood:[86,76],fieldaxe:[60,66],
  parcel:[65,55],stores:[96,72],loft:[60,85]}
const low=barnPoint(0,hayloft.ladder,0),high=barnPoint(0,hayloft.edge,hayloft.height)
export function barnHit(x,y){
  // The strings of the ladder lean towards the loft. Don't treat the
  // large projected rectangle of the barn facade as an indoor hit.
  const t=(y-low[1])/(high[1]-low[1])
  if(t>=-.045&&t<=1.05&&Math.abs(x-low[0]-t*(high[0]-low[0]))<57)return 'ladder'
  let hit=null,limit=1
  for(const [id,[w,h]] of Object.entries(zones)){
    const [a,b]=barnStops[id].iconAt
    const d=((x-a)/w)**2+((y-b)/h)**2
    if(d<limit){limit=d;hit=id}
  }
  return hit
}

// A single concave footprint prevents walkable seams between a stack,
// its wall and the return jamb. The deck and incline have separate feet
// positions controlled by climbing. A ground click stops at the bottom.
const halfLane=hayBarn.opening/2-45
export const barnFootprint=[
  [-468,218],[-165,204],[-153,66],[-halfLane,66],[-halfLane,-281],
  [-183,-309],[-183,-674],[-76,-674],[-76,-622],[76,-622],[76,-674],
  [195,-674],[195,-318],[halfLane,-277],[halfLane,66],[217,66],[217,115],
  [339,115],[339,66],[443,66],[462,-352],[680,-352],[680,-1266],[-468,-1266]
].map(([u,z])=>atBarn(u,z))
