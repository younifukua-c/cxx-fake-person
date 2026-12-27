import {feet} from '../core/walk-plane.js'
import {animateLanding} from './toss-motion.js'
import {onEstate} from '../core/property-space.js'
import {locate,group} from './estate-craft.js'
import {grade} from './estate-grade.js'
import {axeModel} from './estate-woodlot.js'
import {handleLength} from './woodlot-motion.js'
import {cleaningTool} from './housekeeping-tools.js'
import {spiceJar} from './spice-rack.js'
import {heldFeed,bundleScale} from './feed-portions.js'
import {restingLeaf} from './fallen-leaves.js'
import {restingPlant} from './plant-model.js'
import {supplyModel} from './harvest-supply.js'

function restingModel(a,{id,kind,item}){
  const root=group(a.scene)
  root.name='Placed '+id
  if(kind==='plant'||kind==='supply')root.userData.harvest=item
  if(kind==='jar')spiceJar(a,root,id)
  if(kind==='plant')restingPlant(root,item)
  if(kind==='supply')supplyModel(a,root,item)
  if(kind==='jar')a.flush()
  if(kind==='leaf')restingLeaf(a.scene,root,item)
  if(kind==='axe'){
    const axe=group(root,-handleLength*.43,4,0)
    axeModel(a,axe)
    axe.rotation.x=Math.PI/2
    a.flush()
  }
  if(kind==='cleaner'){
    const tool=cleaningTool(root,id)
    tool.group.rotation.x=Math.PI/2
    tool.group.position.set(0,6,-75)
  }
  if(kind==='feed'){
    const feed=heldFeed(root,id)
    feed.scale.setScalar(id==='hay'?bundleScale:.38)
    feed.position.y=id==='hay'?12.8:6.5
  }
  return root
}

// Reuse tools. Harvest IDs increase on every pickup from a new root, so
// release their scene nodes as soon as the specific item leaves the ground.
export function placedItems(a){
  const models=new Map()
  return life=>{
    for(const [key,root] of models){
      const item=life?.placed?.[key]
      root.visible=!!item
      if(root.userData.harvest&&root.userData.harvest!==item?.item){
        root.userData.disposePlant?.()
        root.removeFromParent()
        models.delete(key)
      }
    }
    if(!life?.placed)return
    for(const item of Object.values(life.placed)){
      const {zone,key}=item
      if(!models.has(key))models.set(key,restingModel(a,item))
      const root=models.get(key)
      root.userData.updatePlant?.(item.item)
      const [x,y]=onEstate(zone,item.x,feet(item))
      locate(root,x,y,grade(x,y,zone))
      root.position.y+=item.height||0
      root.rotation.y=item.yaw
      animateLanding(a.scene,root,item)
    }
  }
}
