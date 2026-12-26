import * as T from '/three/three.module.js'
import {onEstate} from '../core/property-space.js'
import {walkingHeight} from '../core/terrain.js'
import {gearHeight,pegYaw} from '../core/coat-hooks.js'
import {locate} from './estate-craft.js'

const {PI}=Math
const approach=(x,on,step)=>on?Math.min(1,x+step):Math.max(0,x-step)
export const ease=(x,a=0,b=1)=>T.MathUtils.smoothstep(x,a,b)

// Read the durable item once on load. Temporary poses belong to this one
// scene, so opening a saved game does not replay the last pick-up.
export function gearMotion(drawSeconds){
  const anchor=new T.Object3D()
  let owner,last,carry,draw
  const state={anchor}
  return (item,t)=>{
    const reset=owner!==item||t<last||t-last>1.5
    const dt=reset?0:t-last
    owner=item
    last=t
    carry=reset?Number(item.held):approach(carry,item.held,dt/.53)
    draw=reset?Number(item.on):approach(draw,item.on&&item.held,dt/drawSeconds)
    state.carry=ease(carry)
    state.draw=draw
    state.dt=dt
    state.reset=reset
    if(!item.held||reset){
      const {id,hanging,zone,x,y}=item
      const [u,v]=onEstate(zone,x,y)
      const ground=zone==='yard'?-21+walkingHeight(x,y):0
      locate(anchor,u,v,ground)
      anchor.position.y+=gearHeight(id,hanging)
      const yaw=item.yaw??pegYaw
      if(id==='raincoat')anchor.rotation.set(hanging?0:-PI/2,yaw,0,'YXZ')
      else if(id==='umbrella')anchor.rotation.set(hanging?0:PI/2,yaw,PI,'YXZ')
      else anchor.rotation.set(hanging?PI/2:0,yaw,0,'YXZ')
      state.hanging=hanging
    }
    return state
  }
}

export function settle(root,{anchor,carry,hanging}){
  root.position.lerp(anchor.position,1-carry)
  root.position.y+=(hanging?8:16)*4*carry*(1-carry)
  root.quaternion.slerp(anchor.quaternion,1-carry)
}

export function stow(rig,root,x,y,z,roll=0,pitch=0){
  root.position.set(x,y,z).applyMatrix4(rig.spine.matrixWorld)
  root.rotation.set(pitch,0,roll)
  root.quaternion.premultiply(rig.spine.getWorldQuaternion(rotation))
}
const rotation=new T.Quaternion()
