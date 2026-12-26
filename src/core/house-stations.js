import {depth} from './country-space.js'
import {walkY} from './walk-plane.js'

// Coordinates in wall space are shared by the shelf, mesh and grip. The
// address names the landing spot, even when someone carries its contents away.
export const medicineShelf={x:214,row:2,y:8.5+2*(178-13)/4,z:26}
const yaw=-Math.atan2((484-544)/depth,1171-852)
const office=(x,z)=>[852+x*Math.cos(yaw)+z*Math.sin(yaw),544+depth*(z*Math.cos(yaw)-x*Math.sin(yaw))]
const vertical=Math.sqrt(1-depth*depth)

export const cleaningRack={
  broom:{at:[875,468],stand:[824,476]},
  mop:{at:[882,492],stand:[831,500]}
}
export const rackCenter=[883,480]

export function installStations(items,rooms,top,drawerY){
  const [rx,ry]=rackCenter,mark=ry-85*vertical
  items.cleaningRack={kind:'tools',at:cleaningRack.broom.stand,icon:['broom','house.cleaningRack',rx,mark],
    hit:[rx-19,mark-50,rx+19,mark+52]}
  function add(id,point,h,at,yaw,icon){
    const [x,y]=point
    const mark=y-h*vertical
    items[id]={kind:'shelf',icon:[icon,'house.'+id,x,mark],at,yaw,
      grip:{x,y,h},hit:[x-12,mark-11,x+12,mark+11]}
  }
  for(const room of ['family','twin']){
    const {foot,table,yaw}=rooms[room],main=room==='family'
    const id=main?'recipeBook':'fieldGuide'
    const sign=main?1:-1
    add(id,foot(table+sign*19,52),top+2,items[room+'Drawer'].at,yaw,'book')
    items[id].gripPoint=foot(table+sign*19,62)
  }
  const {x,y,z}=medicineShelf,[a,b]=office(x,94)
  add('firstAid',office(x,z),y+8,[a,walkY(a,b,'hall')],yaw,'heart')
  items.firstAid.gripPoint=office(x,z+10)
  const {foot,table}=rooms.twin
  const [u,v]=foot(table+14,60)
  items.twinDrawer.lighter={x:u,y:v,h:drawerY-3}
}
