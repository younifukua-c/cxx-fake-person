import {sites} from './grounds.js'
import {counterHeight,counterYaw,kitchenLayout} from './kitchen-layout.js'
import {bathroom,bathFixtures,familyBasin,vanityRim} from './wash-layout.js'
import {casks} from './rain-casks.js'
import {depth} from './country-space.js'
import {wellFoot,wellTurn,wellScale,wellPail} from './well-site.js'

const rise=Math.sqrt(1-depth*depth)
export const cupSize=300
export const shelfFoot=slot=>[kitchenLayout.cup[0]+slot*20,kitchenLayout.cup[1]-slot*2]
export const shelfStand=slot=>{
  const [x,y]=shelfFoot(slot)
  return [x-9,y+71]
}
export const kettleSpot=[28,13.6]
export const kettleTap=[0,11,24]
const offset=([x,y],angle,u,z)=>[x+u*Math.cos(angle)+z*Math.sin(angle),
  y+depth*(z*Math.cos(angle)-u*Math.sin(angle))]
const counter=([x,y],u,z)=>offset([x,y+rise*counterHeight],counterYaw,u,z)
const sink=counter(kitchenLayout.pot,172+Math.sin(-.61)*27,-24+Math.cos(.61)*27)
const kettle=counter(kitchenLayout.pot,...kettleSpot)
const spout=offset(kettle,counterYaw,kettleTap[0],kettleTap[2])
const pail=offset(wellFoot,wellTurn,wellPail[0]*wellScale,wellPail[2]*wellScale)
const tap=({origin,yaw},at)=>({zone:'hall',at,kind:'tap',
  point:offset(origin,yaw,0,30),height:vanityRim})
const sources={
  basin:{zone:'hall',at:kitchenLayout.sink,kind:'tap',point:sink,height:counterHeight},
  bathVanity:tap(bathroom.basin,bathFixtures.bathVanity.at),
  familyBasin:tap(familyBasin,familyBasin.at),
  kitchen:{zone:'hall',at:kitchenLayout.stir,kind:'boiled',point:kettle,height:counterHeight,spout},
  well:{zone:'yard',at:sites.well.at,kind:'well',point:pail,height:(wellPail[1]+16)*wellScale},
  river:{zone:'yard',at:sites.river.at,kind:'river',point:sites.river.iconAt,height:0,
    spout:[sites.river.at[0],sites.river.at[1]-41]}
}
for(const c of casks)sources[c.id]={zone:'yard',at:c.stand,kind:'rain',point:c.tap,height:c.height,
  spout:[c.x,c.y+depth*48]}
// The general interaction marks stand back for other chores. Reach a
// little farther in for filling so a bent elbow can hold the rim level.
for(const [id,[dx,dy]] of Object.entries({basin:[-10,-23],bathVanity:[-12,-4],
  familyBasin:[-3,-8],river:[0,-13],well:[-17,-13]})){
  const source=sources[id]
  source.stand=[source.at[0]+dx,source.at[1]+dy]
}
export const cupSource=id=>Object.hasOwn(sources,id)?sources[id]:null
export const sourceIds=Object.keys(sources)

// The kettle owns a subset of the potable stock. A portion is never
// credited twice when drawn directly from the spout instead of a tap.
export function kettlePortions(s){
  return Math.min(s.life.drinking?.boiled??0,s.stock.water)
}
export function supplyIssue(s,id){
  switch(cupSource(id)?.kind){
    case 'tap':return s.stock.water<1?'emptyStock':null
    case 'boiled':return kettlePortions(s)<1?'emptyStock':null
    case 'rain':return (s.life.caskLitres?.[id]??0)+1e-9<cupSize/1000?'dry':null
    case 'well':case 'river':return null
    default:return 'near'
  }
}
export function fillCup(s,cup,id){
  const source=cupSource(id),state=s.life.drinking
  if(source.kind==='tap'||source.kind==='boiled'){
    const left=kettlePortions(s)-(source.kind==='boiled'?1:0)
    s.stock.water--
    state.boiled=Math.min(left,s.stock.water)
  }else if(source.kind==='rain'){
    const water=s.life.caskLitres
    water[id]=Math.max(0,water[id]-cupSize/1000)
  }
  Object.assign(cup,{ml:cupSize,source:id,waterKind:source.kind,
    drawnDay:s.day,drawnMinute:s.minute})
}
