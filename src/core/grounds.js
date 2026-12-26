import {atRiver,riverX,trailEdge} from './valley-space.js'
import {plan} from './navigation.js'
import {withCountry} from './country-path.js'
import {barnFace,hayBarn,bathroomEntry} from './estate-layout.js'
import {door} from './property-space.js'
export {door,yardOrigin,onEstate} from './property-space.js'
import {level} from './room.js'
import {orchardBlocks} from './orchard.js'
import {ironEntry} from './property-line.js'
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
const farm=plan([[246,454],[342,485],[397,438],[406,381],[486,374],[538,414],[604,366],[650,244],[726,246],[785,297],[922,266],[1097,298],
  [1190,358],[1316,392],[1321,459],[1292,484],...rightPass,[1427,648],[1650,763],...trailEdge(-1),...[
  [1950,987],[2250,1004],[2580,1000],[2780,978],[3042,952],
  [3042,745],[2860,738],[2950,673],[3680,673],[3800,745],[3158,746],[3158,955],
  [3520,972],[4050,1018],[4130,1210],[3750,1364],[3130,1355],[2470,1495],[1900,1400]].map(atRiver),...trailEdge(1).reverse(),
  [1590,1065],[1416,879],...leftPass,[1199,531],[1168,531],[1137,565],[1089,578],
  [564,827],[492,777],[481,701],[260,631],[188,596],[69,603],[-52,707],[-28,861],
  [130,886],[358,928],[358,1622],[-864,1622],[-864,824],[-790,575],[-420,555],
  [-44,540],[169,564],[184,566],[233,542]],
  [deskBase,...orchardBlocks,woodlotBase])
export const yard=withCountry(farm)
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
  shed:{label:'外厕',at:[213,559],iconAt:[140,406]},
  well:{label:'石岸水井',at:[753,277],face:-2.04,iconAt:[681,153]},
  garden:{label:'菜畦',at:[432,652]},
  barn:{label:'谷棚',at:[hayBarn.x,284],iconAt:[hayBarn.x,hayBarn.y-132]},
  pen:{label:'鸡鸭与牛',at:[1188,370],iconAt:[1318,253]},
  river:{label:'河岸取水处',at:atRiver([2508,1015]),iconAt:atRiver([2508,936])},
  fishing:{label:'浅滩',at:atRiver([2772,997]),iconAt:atRiver([2785,925])},
  woodlot:{label:'劈柴墩',at:atRiver([2103,1255]),iconAt:atRiver([2180,1180])},
  gate:{label:'铁门登记',at:gate}
}
// Hit the painted object itself, including when its caption is off screen.
const buildings=[
  ['river',riverX(2410),893,riverX(2610),1005],['fishing',riverX(2650),836,riverX(2920),982],['woodlot',riverX(2130),1115,riverX(2340),1300],
  ['well',624,113,735,247],
  ['shed',34,362,201,555],
  ['barn',...barnFace],['pen',1210,110,1615,292],
  ['gate',1241,398,1498,680],['gate',1058,477,1169,576]
]
export function siteAt(zone,x,y){
  if(zone==='hall'){
    const [l,t,r,b]=bathroomEntry.hit
    const entrance=x>=l&&x<=r&&y>=t&&y<=b
    return entrance||x>=1282&&x<=1494&&y>=204&&y<=396?'indoor':null
  }
  if(zone!=='yard')return null
  if(x>=0&&x<=455&&y>=613+x*.25&&y<=903)return 'garden'
  return buildings.find(([,l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b)?.[0]
}
export const areas={hall:level,yard,outside}
export const samePlace=(a,b)=>(a.zone||'hall')===(b.zone||'hall')
export const atGate=p=>p.zone==='yard'&&Math.hypot(p.x-gate[0],(p.y-gate[1])*2.18)<68
export function moveZone(h,zone,at,heading){
  h.relocate(areas[zone],zone,at,heading)
}
