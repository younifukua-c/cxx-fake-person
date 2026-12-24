import {plan} from './navigation.js'
import {door} from './property-space.js'
export {door,yardOrigin,onEstate} from './property-space.js'
import {level} from './room.js'

// Coordinates are doorsteps and boot marks on the 1672 × 941 courtyard.
// World anchor and scale of the registration desk. Its projected base plus
// boot clearance cuts the corner off the usable yard in front of the fence.
export const gateDesk={x:1112,y:572,scale:.68}
const deskBase=[[-105,-29],[-9,-63],[120,-13],[21,27]]
  .map(([x,y])=>[gateDesk.x+x*gateDesk.scale,gateDesk.y+y*gateDesk.scale])
export const yard=plan([[246,454],[342,485],[397,438],[406,381],[486,374],[538,414],[604,366],[650,244],[726,246],[785,297],[922,266],[1097,298],
  [1190,358],[1316,392],[1321,459],[1218,528],[1168,531],[1137,565],[1089,578],
  [564,827],[492,777],[481,701],[260,631],[188,596],[184,566],[233,542]],[deskBase])
// The short walk through the two gate posts is available only after admission.
export const entryLane=plan([[1146,452],[1230,385],[1488,672],[1485,745],[1376,733],[1280,603]],[])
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
  indoor:{label:'卫生间',at:[1214,526],iconAt:[1390,315]},
  home:{label:'回大厅',at:door.yard,iconAt:[503,403]},
  shed:{label:'外厕',at:[213,559]},
  well:{label:'石岸水井',at:[753,277],face:-2.04,iconAt:[681,153]},
  garden:{label:'菜畦',at:[432,652]},
  barn:{label:'谷棚',at:[940,284],iconAt:[935,136]},
  pen:{label:'鸡鸭与牛',at:[1188,370],iconAt:[1318,253]},
  gate:{label:'铁门登记',at:gate}
}
// Hit the painted object itself, including when its caption is off screen.
const buildings=[
  ['well',624,113,735,247],
  ['shed',34,362,201,555],
  ['barn',750,75,1081,235],['pen',1210,110,1615,292],
  ['gate',1241,398,1498,680],['gate',1058,477,1169,576]
]
export function siteAt(zone,x,y){
  if(zone==='hall')return x>=1282&&x<=1494&&y>=204&&y<=396?'indoor':null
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
