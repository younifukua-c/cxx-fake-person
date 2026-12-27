import * as T from '/three/three.module.js'
import {actorScale,depth,smooth} from '../core/gait.js'
import {feet} from '../core/walk-plane.js'
import {furniture} from '../core/furniture.js'
import {servingPoint,tureen} from './dining-layout.js'

const up=new T.Vector3(0,1,0)

// Lower the dish with both hands. The table supports the weight at the end
// of the reach, before ownership moves from the actor to the table mesh.
export function servePose({spine,head,bowl},p){
  const {serving,serveProgress:u,heading}=p
  const taking=serving==='collect'
  if(serving!=='table'&&serving!=='sink'&&!(taking&&u>0))return
  if(taking)bowl.visible=u>=.5
  const grip=taking?smooth(0,.43,u):1
  const amount=taking?1-smooth(.55,1,u):serving==='sink'?0:smooth(.03,.93,u)
  const contact=grip*amount
  spine.rotation.x+=contact*(.78-spine.rotation.x)
  head.rotation.x-=.27*contact
  const scale=actorScale(p)
  const center=new T.Vector3(44*Math.cos(heading),.61*p.height+3,44*Math.sin(heading))
  if(amount){
    const target=new T.Vector3(...servingPoint(furniture.dining.origin))
    target.x-=p.x
    target.z-=feet(p)/depth
    center.lerp(target,amount)
    center.y+=5*Math.sin(Math.PI*amount)
  }
  return {center:center.divideScalar(scale),size:tureen.scale/scale,yaw:Math.PI/2-heading,grip}
}

// Resolve the pose in the same ground frame as the plated bowl. Cancelling
// the spine's pitch and roll keeps the broth level during a step or a turn.
export function alignDish({root,bowl},{center,size,yaw}){
  const base=root.parent
  bowl.position.copy(bowl.parent.worldToLocal(base.localToWorld(center)))
  const orientation=base.getWorldQuaternion(new T.Quaternion())
    .multiply(new T.Quaternion().setFromAxisAngle(up,yaw))
  bowl.quaternion.copy(bowl.parent.getWorldQuaternion(new T.Quaternion())).invert().multiply(orientation)
  bowl.scale.setScalar(size)
}
