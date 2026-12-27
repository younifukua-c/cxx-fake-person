import {feet} from '../core/walk-plane.js'
import {onEstate} from '../core/property-space.js'
import {locate,group} from './estate-craft.js'
import {grade} from './estate-grade.js'
import {axeModel} from './estate-woodlot.js'
import {handleLength} from './woodlot-motion.js'
import {cleaningTool} from './housekeeping-tools.js'
import {spiceJar} from './spice-rack.js'
import {heldFeed,bundleScale} from './feed-portions.js'
import {restingLeaf} from './fallen-leaves.js'

function restingModel(a,{id,kind,item}){
  const root=group(a.scene)
  root.name='Placed '+id
  if(kind==='jar')spiceJar(a,root,id)
  if(kind==='leaf')restingLeaf(a.scene,root,item)
  if(kind==='axe'){
    const axe=group(root,-handleLength*.43,4,0)
    axeModel(a,axe)
    axe.rotation.x=Math.PI/2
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

// Keep meshes through pickup and re-placement. No duplicate shelf or
// hand instances are drawn and no geometry is rebuilt on ordinary frames.
export function placedItems(a){
  const models=new Map()
  return life=>{
    for(const [key,root] of models)root.visible=!!life?.placed?.[key]
    if(!life?.placed)return
    for(const item of Object.values(life.placed)){
      const {zone,key}=item
      if(!models.has(key))models.set(key,restingModel(a,item))
      const root=models.get(key)
      const [x,y]=onEstate(zone,item.x,feet(item))
      locate(root,x,y,grade(x,y,zone))
      root.position.y+=item.height||0
      root.rotation.y=item.yaw
    }
  }
}
