import {plan} from './navigation.js'
import {level} from './room.js'

// Coordinates are doorsteps and boot marks on the 1672 × 941 courtyard.
export const yard=plan([[246,454],[420,380],[650,244],[726,246],[785,297],[922,266],[1097,298],
  [1190,358],[1316,392],[1321,459],[1218,528],[1168,531],[1137,565],[1089,578],
  [564,827],[492,777],[481,701],[260,631],[188,596],[184,566],[233,542]],[])
export const outside=plan([[1306,740],[1445,670],[1550,690],[1455,796],[1330,800]],[])
export const gate=[1210,434],visitor=[1425,694]
export const door={hall:[1285,716],yard:[431,385]}
// Keep a clear approach lane for people coming the other way.
const landings={hall:[[1138,681],[1055,636],[1116,573]],yard:[[508,440],[578,408],[436,474]]}
export function enterZone(world,h,dest){
  const point=landings[dest].find(([x,y])=>!world.all.some(p=>p!==h.person&&p.zone===dest&&!p.absent&&!p.private&&
    Math.hypot(x-p.x,(y-p.y)*2.18)<78))
  if(!point)return false
  moveZone(h,dest,point,dest==='yard'?.26:-2.42)
  return true
}
export const sites={
  home:{label:'回大厅',at:door.yard},
  shed:{label:'外厕',at:[213,559]},
  garden:{label:'菜畦',at:[432,652]},
  barn:{label:'谷棚',at:[940,284]},
  pen:{label:'鸡鸭与牛',at:[1188,370]},
  gate:{label:'铁门登记',at:gate}
}
export const areas={hall:level,yard,outside}
export const samePlace=(a,b)=>(a.zone||'hall')===(b.zone||'hall')
export const atGate=p=>p.zone==='yard'&&Math.hypot(p.x-gate[0],p.y-gate[1])<68
export function moveZone(h,zone,at,heading){
  h.relocate(areas[zone],zone,at,heading)
}
