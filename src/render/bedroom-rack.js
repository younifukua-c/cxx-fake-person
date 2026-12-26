import {group} from './estate-craft.js'

// The moving furniture owns the sockets. The hall, the player's hands and
// the bedroom all use the same three models, including when a save is read.
const cabinets=new WeakMap()
function slot(scene,parent,id,key,x,y,z,yaw,roll=0){
  if(!cabinets.has(scene))cabinets.set(scene,{})
  const room=cabinets.get(scene)
  const anchor=group(parent,x,y,z)
  anchor.rotation.set(0,yaw,roll,'YXZ')
  room[id]??={}
  room[id][key]=anchor
}

export function closetHooks(scene,parent,room){
  slot(scene,parent,room+'Closet','raincoat',15,108,0,Math.PI/2)
  slot(scene,parent,room+'Closet','umbrella',41,115.5,0,Math.PI/2,Math.PI)
}
export function drawerSlot(scene,parent,room){
  slot(scene,parent,room+'Drawer','flashlight',-.5,1,12,Math.PI/2)
}

export function fitInCabinet(scene,model,item,state){
  if(item.storedIn){
    const socket=cabinets.get(scene)?.[item.storedIn]?.[item.id]
    if(!socket)return false
    socket.getWorldPosition(state.anchor.position)
    socket.getWorldQuaternion(state.anchor.quaternion)
    state.stored=true
    state.hanging=item.id==='raincoat'
    if(item.id!=='raincoat')state.draw=0
  }else if(state.reset||!item.held||state.carry===1)state.stored=false
  if(item.id==='raincoat'){
    const fold=state.stored?1-state.carry:0
    model.root.scale.set(1-.53*fold,1-.21*fold,1-.07*fold)
  }
  return true
}
