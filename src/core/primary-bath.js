import {passage} from './bedroom-passages.js'

// The old west wall is now the shared wall. Its positive normal points
// into the en suite. Distances along the wall are unprojected floor units.
export const primaryPassage=passage('En suite door',20,217,129,554,438,116)
const {point,local,center}=primaryPassage
const back=134,front=591,width=354
export const bathroomPoint=(along,west)=>point(along-center,west)
export const primaryOutline=[
  bathroomPoint(back,width),bathroomPoint(back,0),
  bathroomPoint(front,0),bathroomPoint(front,width)
]
export function inPrimaryBath(x,footY,pad=0){
  const [u,v]=local(x,footY)
  return v>=-pad&&v<=width+pad&&u+center>=back-pad&&u+center<=front+pad
}

// Allow for the fixture projecting above its footprint when picking it.
// Keep the yard walkable immediately beyond the physical outer walls.
export function primaryScreen(x,y){
  return x<0&&(inPrimaryBath(x,y,10)||inPrimaryBath(x,y+110,10))
}

export function primaryYardBoundary([u,v]){
  return [[back-50,width+51],[front+50,width+51],[front+50,58]].map(([d,w])=>{
    const [x,y]=bathroomPoint(d,w)
    return [x-u,y-v]
  })
}
