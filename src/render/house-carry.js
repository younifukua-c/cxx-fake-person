import * as T from '/three/three.module.js'
import {depth,locate} from './estate-craft.js'
import {shelfItems} from '../core/house-items.js'
import {bedroomItems} from '../core/bedroom-layout.js'
import {feet} from '../core/walk-plane.js'
import {animateLanding} from './toss-motion.js'
import {onEstate} from '../core/property-space.js'
import {walkingHeight} from '../core/terrain.js'
import {supply} from './house-supplies.js'
import {handleSocket} from './house-reach.js'
import {carryLeaf} from './fallen-leaves.js'
import {smooth} from '../core/gait.js'

const indexed=new WeakMap()
export function householdSupplies(a){
  const models=Object.fromEntries(shelfItems.map(id=>[id,supply(a,id)]))
  const tray=a.scene.getObjectByName('twin drawer tray')
  const office=a.scene.getObjectByName('Office')
  indexed.set(a.scene,models)
  function update(time,life){
    for(const id of shelfItems){
      const item=life?.houseItems?.[id]
      const {root,pose,height}=models[id]
      root.visible=!item?.carrier
      pose(0,!!item?.carrier&&!!item.on,time)
      if(item?.carrier)continue
      if(item?.zone){
        const [x,y]=onEstate(item.zone,item.x,feet(item))
        const base=item.zone==='yard'?-21+walkingHeight(item.x,item.y):0
        locate(root,x,y,base)
        root.position.y+=height
        root.rotation.set(id==='lighter'?Math.PI/2:0,item.yaw,0,'YXZ')
        animateLanding(a.scene,root,item)
      }else if(id==='lighter'){
        // The back right corner of the owner's moving drawer. Leave the
        // forward well clear for the original full-length flashlight.
        root.position.set(14,-4,-3)
        tray.localToWorld(root.position)
        tray.getWorldQuaternion(root.quaternion)
        root.rotateX(Math.PI/2)
      }else{
        const {grip:{x,y,h},yaw}=bedroomItems[id]
        if(id==='firstAid'&&office)root.visible=office.visible
        root.position.set(x,h,y/depth)
        root.rotation.set(0,yaw,0)
      }
    }
  }
  update(0)
  return update
}

const forward=new T.Vector3()
function carrySupply(item,id,rig,p,grasp){
  const kit=id==='firstAid',lighter=id==='lighter'
  const {root,pose}=item
  const action=p.active
  const u=action?.started&&action.itemUse===id?p.phase/action.duration:0
  const inspect=smooth(0,.33,u)*(1-smooth(.76,1,u))
  const reading=!kit&&!lighter
  root.visible=true
  if(!lighter)pose(inspect)
  else if(action?.started&&action.ignite)pose(0,p.phase/action.duration>.2,p.phase)
  const yaw=rig.root.rotation.y
  root.rotation.set(reading?.28+inspect*.43:0,yaw,0,'YXZ')
  if(action&&!action.itemUse){
    root.position.copy(handleSocket(rig.limbs[0].hand))
  }else{
    const x=-192+(kit?68:99)*inspect
    const y=kit?600:lighter?750:673
    const z=kit?226:188
    grasp(rig,root,0,x,y+141*inspect,z+107*inspect,forward.set(0,0,1),1,true)
  }
  if(kit)root.position.y-=12
  if(reading){
    root.position.add(forward.set(0,5,6).applyQuaternion(root.quaternion))
    if(inspect)rig.head.rotation.x+=inspect*.3
  }
}

// The coat, umbrella and torch are still the originals built by estateGear.
// A resident can carry one back to the hall without borrowing the player's rig.
export function carryHousehold(scene,gear,rig,p,grasp,time){
  const id=p.houseCarry,item=indexed.get(scene)?.[id]
  if(id==='leaf')return carryLeaf(scene,rig,p,grasp)
  if(item)return carrySupply(item,id,rig,p,grasp)
  const model=gear[id]
  if(!model)return
  const {root}=model
  root.visible=true
  if(id==='raincoat'){
    // Fold the original coat. With full carry, the resting anchor has
    // zero weight and the rolled cloth can follow the hand directly.
    model.dress(rig,{draw:0,carry:1,dt:0,anchor:root},0,time,p)
    root.rotation.set(-.21,rig.root.rotation.y,.21,'YXZ')
    grasp(rig,root,0,-193,671,268,forward.set(1,0,0),1,true)
    return
  }
  if(id==='umbrella'){
    model.deploy(0,0)
    model.frame.position.set(0,0,0)
  }
  root.rotation.set(id==='umbrella'?-.27:.42,rig.root.rotation.y,0,'YXZ')
  grasp(rig,root,0,-190,id==='umbrella'?682:625,225,
    forward.set(0,id==='umbrella'?1:0,id==='umbrella'?0:1),1,true)
}
