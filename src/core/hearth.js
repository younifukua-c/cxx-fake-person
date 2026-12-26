import {depth} from './country-space.js'

// Same wall-local frame as the room mesh. Along is measured from the
// centre of the hearth. Out points into the room, in unprojected units.
export const hearth={
  wall:[128,557,654,441],center:315,
  slab:{width:213,depth:89,offset:43}
}
const [x,y,u,v]=hearth.wall
const angle=Math.atan2((v-y)/depth,u-x)
const c=Math.cos(angle),s=Math.sin(angle)
export function hearthPoint(along,out){
  const a=hearth.center+along
  return [x+a*c-out*s,y+(a*s+out*c)*depth]
}

const {width,offset,depth:span}=hearth.slab
export const hearthFront=offset+span/2
// The raised stone apron projects beyond the grate. Leave room for a
// stride, the boot and a turn, including around the two front corners.
const sideClearance=64,side=width/2+sideClearance,front=hearthFront+43
export const hearthBoundary=[
  hearthPoint(-side,-sideClearance),hearthPoint(side,-sideClearance),
  hearthPoint(side,front),hearthPoint(-side,front)
]

function stand(along,out){
  const at=hearthPoint(along,out)
  const [tx,ty]=hearthPoint(0,45)
  return {at,face:Math.atan2((ty-at[1])/depth,tx-at[0])}
}

// Leave a full person's width between the chair-side station and the
// guest, so the seated occupant can rise while someone else warms up.
export const hearthMarks={
  tend:stand(-2,169),
  visit:stand(-116,155),
  stove:stand(-96,154)
}
