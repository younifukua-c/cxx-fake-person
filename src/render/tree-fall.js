import * as T from '/three/three.module.js'
import {depth,vertical,group} from './estate-craft.js'
import {treeGrowth} from '../core/timber.js'
import {groundDepth} from '../core/terrain.js'
import {countryHeight} from '../core/country-space.js'

// Remember only the struck tree. The live stand can then publish its stump
// and re-use the instance slot, even while the crown is still coming down.
function capture(a,yard,tree){
  const wild=tree.id.startsWith('wild:')
  const height=tree.altitude??(wild?countryHeight(tree.x,tree.y/depth):0)
  const z=(tree.y+vertical*height)/depth
  const original=tree.elm!=null?a.farmElms[tree.elm]:tree.fruit?yard.getObjectByName(tree.label):null
  if(original){
    const scale=original.scale.clone(),q=original.quaternion.clone()
    return {
      show(rotation){
        original.visible=true
        original.scale.copy(scale)
        original.quaternion.copy(rotation).multiply(q)
      },
      release(cut){
        original.quaternion.copy(q)
        if(cut)original.visible=false
      }
    }
  }

  const crown=group(yard,tree.x,height,z)
  crown.visible=false
  const m=new T.Matrix4(),position=new T.Vector3(),color=new T.Color()
  const name=(wild?'Woodland ':'Estate ')+tree.kind
  for(const batch of yard.getObjectsByProperty('name',name)){
    if(!batch.isInstancedMesh)continue
    for(let i=0;i<batch.count;i++){
      batch.getMatrixAt(i,m)
      position.setFromMatrixPosition(m).add(batch.parent.position)
      if(Math.abs(position.x-tree.x)>.1||Math.abs(position.z-z)>.1)continue
      const part=new T.InstancedMesh(batch.geometry,batch.material,1)
      part.setMatrixAt(0,m.setPosition(0,0,0))
      batch.getColorAt(i,color)
      part.setColorAt(0,color)
      part.castShadow=part.receiveShadow=true
      part.customDepthMaterial=batch.customDepthMaterial
      crown.add(part)
      break
    }
  }
  return {
    show(rotation){crown.visible=true;crown.quaternion.copy(rotation)},
    release(){crown.removeFromParent();for(const m of crown.children)m.dispose()}
  }
}

export function treeFall(a,yard){
  let struck,falling
  const rotation=new T.Quaternion()
  return (t,life,p)=>{
    const action=p?.active,tree=action?.tree,day=life.plan?.day??1
    if(struck&&struck.tree!==tree){
      const cut=life.timber?.cuts?.[struck.tree.id]===day
      if(cut){
        falling?.model.release(true)
        falling={...struck,start:t}
      }else struck.model.release(false)
      struck=null
    }
    if(tree&&!struck&&action.started&&treeGrowth(life,day,tree)>0){
      const axis=new T.Vector3(groundDepth(tree)-groundDepth(p),0,p.x-tree.x).normalize()
      struck={tree,axis,model:capture(a,yard,tree)}
    }
    if(!falling)return
    const elapsed=t-falling.start
    const duration=Math.min(1.48,.92*Math.sqrt(falling.tree.height/420))
    const u=Math.max(0,elapsed/duration)
    if(u>1.48){
      falling.model.release(true)
      falling=null
      return
    }
    // Acceleration grows as the centre of mass leaves the stump. The
    // crown catches on its branches and rebounds slightly on impact.
    const lean=u<1?.09*u+1.35*u*u:1.44-.092*Math.sin(17*(u-1))*Math.exp(-8*(u-1))
    falling.model.show(rotation.setFromAxisAngle(falling.axis,lean))
  }
}
