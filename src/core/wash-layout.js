import {centimeters} from './home-scale.js'
import {depth} from './country-space.js'
import {passage} from './bedroom-passages.js'
import {bathroomEntry} from './estate-layout.js'
import {walkY} from './walk-plane.js'
import {primaryPassage,bathroomPoint} from './primary-bath.js'

const rise=Math.sqrt(1-depth*depth)
export const vanityRim=centimeters(86)
const wetFloor=([x,y])=>[x,walkY(x,y,'hall')]
const stand=(along,west)=>wetFloor(bathroomPoint(along,west))
const facing=primaryPassage.angle+Math.PI/2
export const familyBasin={origin:bathroomPoint(140,105),yaw:facing,
  at:stand(272,105),width:108,length:65}
const {origin:[x,y],yaw}=familyBasin
const mark=[x+Math.sin(yaw)*40,y+depth*Math.cos(yaw)*40-vanityRim*rise]
export const familyBasinStation={
  at:familyBasin.at,icon:['soap','bath.familyBasin',...mark],
  hit:[mark[0]-37,mark[1]-22,mark[0]+30,mark[1]+48]
}

// In the shared bathroom people use the existing private entrance.
const orientation=Math.atan(.152/depth)
export const bathroom={
  basin:{origin:[1347,339],yaw:orientation,width:110,length:66},
  wc:{origin:[1226,357],yaw:orientation},
  tub:{origin:[1463,446],yaw:-.13,width:centimeters(75),length:centimeters(165)}
}

// Use the shared entrance for queueing. Fixture markers follow the porcelain,
// even when its interaction point is on the other side of the sliding door.
export const primaryBathroom={
  basin:familyBasin,
  wc:{origin:bathroomPoint(140,252),yaw:facing,at:stand(287,249)},
  tub:{...bathroom.tub,origin:bathroomPoint(444,284),yaw:facing,at:stand(456,166)}
}
// From the bedroom, cross the opening between the two studs. The return
// edge stays on the dry side of the bath and in front of the two cabinets.
export const primaryFloor=[
  [455,-66],[455,62],[529,67],[529,173],[352,173],[287,273],
  [267,273],[259,63],[421,63],[421,-62]
].map(([along,west])=>stand(along,west))
export const primaryLanding=inside=>wetFloor(primaryPassage.point(0,inside?84:-78))
const [bx,by]=bathroom.basin.origin,[tx,ty]=bathroom.tub.origin
export const bathCaddy={height:centimeters(54),z:bathroom.tub.length/2-19}
export const dispensers={
  shampoo:{x:-26,mode:'hair'},
  gel:{x:-13,mode:'bathe'}
}
// Project the pump bodies from the same local shelf used by the mesh.
function pumpMark(id,{x,mode},tub=bathroom.tub){
  const {yaw,origin:[tx,ty]}=tub,c=Math.cos(yaw),s=Math.sin(yaw),z=bathCaddy.z+1
  const mark=[tx+x*c+z*s,ty+depth*(z*c-x*s)-(bathCaddy.height+15)*rise]
  return [id,{at:tub.at??bathroomEntry.tub,icon:['soap','bath.'+id,...mark],mode}]
}
const primary=primaryBathroom
const fixtureMark=(unit,z,height)=>{
  const {origin:[x,y],yaw}=unit
  return [x+Math.sin(yaw)*z,y+depth*Math.cos(yaw)*z-height*rise]
}
const [dx,dy]=primaryPassage.point()
export const primaryFixtures={
  primaryDoor:{at:primaryLanding(false),icon:['door','bath.entry',dx,dy-113*rise]},
  primaryShampoo:pumpMark('shampoo',dispensers.shampoo,primary.tub)[1],
  primaryGel:pumpMark('gel',dispensers.gel,primary.tub)[1],
  primaryTub:{at:primary.tub.at,icon:['drop','bath.tub',...fixtureMark(primary.tub,0,bathCaddy.height)]},
  primaryWC:{at:primary.wc.at,icon:['toilet','bath.toilet',...fixtureMark(primary.wc,54,centimeters(43))]},
  familyBasin:familyBasinStation
}
export const primaryHits=Object.entries(primaryFixtures).map(([id,{icon:[,,x,y],hit,mode}])=>{
  const [w,h]=mode?[6.4,12]:id==='primaryDoor'?[18,85]:id==='primaryTub'?[45,53]:[31,39]
  return [id,...(hit??[x-w,y-h,x+w,y+h])]
})
export const bathFixtures={
  // Keep the marker on the lower cabinet. The rim projects onto the bedroom floor.
  bathVanity:{at:bathroomEntry.mirror,icon:['soap','bath.vanity',bx,by-10]},
  bathTub:{at:bathroomEntry.tub,icon:['drop','bath.tub',tx,ty-bathCaddy.height*rise]},
  ...Object.fromEntries(Object.entries(dispensers).map(([id,pump])=>pumpMark(id,pump)))
}
export function bathFixtureAt(x,y){
  for(const id of Object.keys(dispensers)){
    const [,,u,v]=bathFixtures[id].icon
    if(Math.abs(x-u)<=6.4&&Math.abs(y-v)<=12)return id
  }
  if(x>=tx-52&&y>=ty-105)return 'bathTub'
  return x>=bx-65?'bathVanity':'indoor'
}

export const bathroomPassage=passage('Bathroom door',...bathroomEntry.wall,bathroomEntry.center,bathroomEntry.width)
// Project each vertex back into the walking plane. Keep the lane narrow
// through the jambs until the inside face of the sliding leaves is clear.
const threshold=bathroomPassage.point
export const bathroomFloor=[
  threshold(-16,69),threshold(-16,-96),[1232,440],[1233,415],[1300,404],
  [1364,389],[1383,386],[1388,390],[1373,427],[1362,478],
  threshold(16,-96),threshold(16,58)
].map(([x,y])=>[x,walkY(x,y,'hall')])
