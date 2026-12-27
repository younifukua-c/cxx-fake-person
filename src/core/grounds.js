import {atRiver,riverX,trailEdge} from './valley-space.js'
import {plan} from './navigation.js'
import {withCountry} from './country-path.js'
import {withTrunks} from './woodland-path.js'
import {atPen,siloBase,granary,insideBarnFace,insidePen,farmService,bathroomEntry} from './estate-layout.js'
import {barnFootprint as barn} from './barn-space.js'
import {door,yardOrigin} from './property-space.js'
import {primaryYardBoundary} from './primary-bath.js'
import {porchPoint} from './door-space.js'
export {door,yardOrigin,onEstate} from './property-space.js'
import {level} from './room.js'
import {walkY} from './walk-plane.js'
import {orchardBlocks} from './orchard.js'
import {ironEntry} from './property-line.js'
import {hitsPrivy,privyBoundary,shedSite} from './outhouse.js'
import {depth} from './gait.js'

// Locations remain in the courtyard's local coordinates, including the
// orchard west of the back step and the trail through the iron gate.
// World anchor and scale of the registration desk. Its projected base plus
// boot clearance cuts the corner off the usable yard in front of the fence.
export const gateDesk={x:1112,y:572,scale:.68}
const deskBase=[[-105,-29],[-9,-63],[120,-13],[21,27]]
  .map(([x,y])=>[gateDesk.x+x*gateDesk.scale,gateDesk.y+y*gateDesk.scale])
// Both walkers and admitted visitors must clear the full length of the
// inward-opening leaves before they turn for the barn or registration desk.
function gatePass(across,forward){
  const {x,y,yaw}=ironEntry
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return [x+across*c+forward*s,y+depth*(forward*c-across*s)]
}
const rightPass=[gatePass(62,-190),gatePass(62,0)]
const leftPass=[gatePass(-62,0),gatePass(-62,-190)]
// Leave the chopping stance clear on the west and follow the offset stack
// on the north so a person can reach the block without crossing the firewood.
const woodlotBase=[[2118,1220],[2210,1220],[2210,1189],[2378,1189],[2378,1303],[2118,1303]].map(atRiver)
// Keep shoulders clear of both posts until the walker has descended the
// stairs. Leaving sideways used to send the left boot through a column.
const porchEdge=[[246,454],porchPoint(-182,265),porchPoint(-78,265),porchPoint(-78,188),
  porchPoint(-108,145),porchPoint(-108,70),[406,381],[486,374],
  porchPoint(95,70),porchPoint(95,158),porchPoint(80,186),porchPoint(80,265),porchPoint(182,265),
  porchPoint(182,34),[650,244],[726,246],[785,297]]
const gateEast=[[1321,459],[1292,484],...rightPass,[1427,648],[1650,763]]
const gateWest=[[1590,1065],[1416,879],...leftPass,[1199,531],[1168,531],[1137,565],[1089,578]]
const garden=[[564,827],[492,777],[481,701],[260,631],[188,596],[69,603],[-52,707],[-28,861],[130,886],[358,928]]
const shedEdge=[[-790,575],[-420,555],[-44,540],[169,564],[184,566],[233,542]]
const landing=[[1950,987],[2250,1004],[2580,1000],[2780,978],[3042,952],[3042,745],[2860,738]]
const crossing=[[3158,746],[3158,955],[3520,972],[4050,1018]]
const obstacles=[deskBase,...orchardBlocks,woodlotBase]

// Dusk still uses the original baked apron, trail and bank.
export function farmGrounds(apron){
  const farm=plan([...porchEdge,...apron,...gateEast,...trailEdge(-1),...[
    ...landing,[2950,673],[3680,673],[3800,745],...crossing,
    [4130,1210],[3750,1364],[3130,1355],[2470,1495],[1900,1400]].map(atRiver),...trailEdge(1).reverse(),
    ...gateWest,...garden,[358,1622],[-864,1622],[-864,824],...shedEdge],obstacles)
  return withCountry(farm)
}

// A walker may now circle the house, silo and working buildings. Follow
// the front steps but keep the former shed spur open for through traffic.
const house=[...porchEdge,[805,95],[605,94],[595,-75],[170,-308],
  [-1066,-185],...primaryYardBoundary(yardOrigin),[-1060,295],[-869,530],...shedEdge.slice(0,3),[233,542]]
const silo=Array.from({length:12},(_,i)=>[siloBase[0]+(granary.r+50)*Math.cos(i*Math.PI/6),
  siloBase[1]+depth*(granary.r+50)*Math.sin(i*Math.PI/6)])
const pen=[atPen(-306,190),atPen(306,190),atPen(306,-307),atPen(-306,-307)]
// Both edges of the pasture rail leave a walk-through opening facing the elm.
const pasture=[[3505,-84],[3738,-200],[3901,-472],[4537,-692],[4862,-511],[4769,120],
  [4590,145],[4572,102],[4680,86],[4772,-496],[4537,-642],[3991,-452],[3822,-166],[3615,-96],
  atPen(-174,-115),[3523,46]]
const rail=[atPen(208,193),[4428,166],[4409,121],atPen(204,98)]

// Only the bridge connects the two banks. The path north of the stream
// widens into the folded ridges, keeping the riverbed out of the graph.
const banks=[...landing,[2290,715],[1970,560],[1830,530],[1830,-720],[4860,-720],
  [4860,532],[4680,638],[4180,600],[3890,568],[3540,655],[3350,718],[3170,680],
  ...crossing,[4610,1020],[4610,2160],[1820,2160]].map(atRiver)
const boundary=[...gateEast,[1910,730],[5100,730],[5180,115],[5220,0],[11000,0],[11076,973],...banks,
  [1680,1860],...gateWest,...garden,[408,1870],[-1860,1950],[-2176,955],[-2015,-1280],
  [1260,-1430],[3320,-1630],[4960,-1400],[5080,-146],[4810,454],[4260,548],
  [2960,592],[2100,366],[1740,377],[1505,391]]
export const yard=withCountry(withTrunks(plan(boundary,[...obstacles,house,barn,silo,pen,pasture,rail,privyBoundary])))
// An unregistered guest stays outside. After admission, the guest uses
// a dedicated lane until there is room to join the shared walking area.
export const entryLane=plan([[1146,452],[1230,385],...rightPass,[1488,672],[1485,745],[1376,733],
  ...leftPass,[1199,531]],[])
export const outside=plan([[1306,740],[1445,670],[1550,690],[1455,796],[1330,800]],[])
export const gate=[1210,434],visitor=[1425,694]
export function enterZone(world,h,dest){
  const p=h.person,start=door[p.zone],end=door[dest]
  if(!start||!end||p.zone===dest||Math.hypot(p.x-start[0],p.y-start[1])>2)return false
  if(world.all.some(q=>q!==p&&!q.private&&!q.absent&&q.zone===dest&&
    Math.hypot(q.x-end[0],(q.y-end[1])*2.18)<54))return false
  const stride=p.gait
  moveZone(h,dest,end,p.heading)
  if(stride){
    for(const foot of [stride,...stride.legs,stride.moving?.from]){
      if(!foot)continue
      foot.x+=end[0]-start[0];foot.y+=end[1]-start[1]
    }
    p.gait=stride
  }
  return true
}
export const sites={
  indoor:{label:'卫生间',at:bathroomEntry.at,iconAt:bathroomEntry.iconAt},
  home:{label:'回大厅',at:door.yard,iconAt:[503,403]},
  shed:shedSite,
  well:{label:'石岸水井',at:[753,277],face:-2.04,iconAt:[681,153]},
  garden:{label:'菜畦',at:[432,652]},
  barn:{label:'谷仓',...farmService.barn},
  pen:{label:'鸡鸭与牛',...farmService.pen},
  river:{label:'河岸取水处',at:atRiver([2508,1015]),iconAt:atRiver([2508,936])},
  fishing:{label:'浅滩',at:atRiver([2772,997]),iconAt:atRiver([2785,925])},
  woodlot:{label:'劈柴墩',at:atRiver([2103,1255]),iconAt:atRiver([2180,1180])},
  gate:{label:'铁门登记',at:gate}
}
// Hit the painted object itself, including when its caption is off screen.
const buildings=[
  ['river',riverX(2410),893,riverX(2610),1005],['fishing',riverX(2650),836,riverX(2920),982],['woodlot',riverX(2130),1115,riverX(2340),1300],
  ['well',624,113,735,247],
  ['gate',1241,398,1498,680],['gate',1058,477,1169,576]
]
export function siteAt(zone,x,y){
  if(zone==='hall'){
    const [l,t,r,b]=bathroomEntry.hit
    if(x>=l&&y<=b&&(level.walkable([x,y])||level.walkable([x,walkY(x,y,zone)])))return null
    const entrance=x>=l&&x<=r&&y>=t&&y<=b
    const tub=x>=1411&&x<=1515&&y>=341&&y<=488
    return entrance||tub||x>=1282&&x<=1494&&y>=204&&y<=396?'indoor':null
  }
  if(zone!=='yard')return null
  if(hitsPrivy(x,y))return 'shed'
  if(insideBarnFace(x,y))return 'barn'
  if(insidePen(x,y))return 'pen'
  if(x>=0&&x<=455&&y>=613+x*.25&&y<=903)return 'garden'
  return buildings.find(([,l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b)?.[0]
}
export const areas={hall:level,yard,outside}
export const samePlace=(a,b)=>(a.zone||'hall')===(b.zone||'hall')
export const atGate=p=>p.zone==='yard'&&Math.hypot(p.x-gate[0],(p.y-gate[1])*2.18)<68
export function moveZone(h,zone,at,heading){
  h.relocate(areas[zone],zone,at,heading)
}
