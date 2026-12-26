import * as T from '/three/three.module.js'
import {rainSurface,surface} from './rain-columns.js'

// Batching preserves each building's local frame. Select the top courses
// and exposed walls by assembly, including roofs outside the yard node.
// Preserve the physical cover of a building while its front is sectioned.
const structures=new Map([
  ['FarmhouseFront',[surface.house,12]],['Entry porch',[surface.house,142]],
  ['Hayloft',[surface.roof,194]],['Feed silo',[surface.roof,180]],
  ['Paddock',[surface.roof,202]],['Outhouse',[surface.roof,138]],
  ['Well',[surface.roof,70]]
])
function visible(mesh){
  for(let p=mesh;p;p=p.parent)if(!p.visible)return false
  return true
}

export function rainReceivers(a,yard,slope){
  const fixed=rainSurface(slope),forest=rainSurface(slope),garden=rainSurface(slope)
  const orchard=rainSurface(slope),broadleaf=rainSurface(slope)
  const layers=[fixed,forest,garden,orchard,broadleaf]
  const crops=[],groves=[],trees=[]
  const inverse=new T.Matrix4(),tm=new T.Matrix4(),placement=new T.Matrix4()
  function write(target,mesh,type,minimum){
    mesh.updateWorldMatrix(true,false)
    tm.multiplyMatrices(inverse,mesh.matrixWorld)
    const n=mesh.isInstancedMesh?mesh.count:1
    for(let i=0;i<n;i++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(i,placement)
        placement.premultiply(tm)
      }else placement.copy(tm)
      if(type===surface.leaf)target.foliage(mesh.geometry,placement)
      else target.mesh(mesh.geometry,placement,type,minimum)
    }
  }
  function collect(){
    yard.updateWorldMatrix(true,false)
    inverse.copy(yard.matrixWorld).invert()
    const s=a.surfaces
    a.scene.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.geometry?.attributes.position)return
      const mat=mesh.material
      if(mat===s.pipLeaf||mat===s.elmLeaf||mat.userData?.deciduous==='orchard'||
         mat.userData?.deciduous==='elm')return groves.push(mesh)
      const movingShrub=mat===s.shrub&&mesh.instanceMatrix?.usage===T.DynamicDrawUsage
      if(mat.userData?.windKind==='outerFir'||mat.userData?.deciduous==='crown'||movingShrub){
        if(mesh.isInstancedMesh)return trees.push(mesh)
        if(mat.userData?.deciduous)return groves.push(mesh)
        return write(fixed,mesh,surface.leaf)
      }
      if(mesh.name==='River')return write(fixed,mesh,surface.pool)
      if(mesh.name==='Furrows')return crops.push(mesh)
      if(mat===s.shadow||mat.isMeshBasicMaterial||mat.transparent)return
      for(let p=mesh.parent;p;p=p.parent){
        if(p.name==='Kitchen garden'){
          if(mat===s.foliage||mat===s.leaf||mat===s.fruitSkin)crops.push(mesh)
          return
        }
        const building=structures.get(p.name)
        if(building){
          write(fixed,mesh,...building)
          return
        }
      }
      if(mat===s.leaf||mat===s.underLeaf||mat===s.shrub||mat===s.creeper||mat===s.sedge)
        write(fixed,mesh,surface.leaf)
    })
  }
  const plantState=[],treeState=[]
  const fields=['seed','growth','buried','tilled','weed','trusses']
  function replanted(beds){
    let changed=false,n=0
    if(beds)for(const b of beds)for(const key of fields){
      if(plantState[n]!==b?.[key])changed=true
      plantState[n++]=b?.[key]
    }
    if(plantState.length!==n){plantState.length=n;changed=true}
    return changed
  }
  let revision=0,lastDay,lastGrowth,lastCuts
  function refresh(life,loss=0){
    if(!revision)collect()
    const day=life?.plan?.day??1,growth=life?.timber?.revision??0
    const changed=lastDay!==day||lastGrowth!==growth||lastCuts!==life?.timber?.cuts
    if(changed){
      lastDay=day;lastGrowth=growth;lastCuts=life?.timber?.cuts
      orchard.hits.clear()
      for(const o of groves)if(visible(o))write(orchard,o,surface.leaf)
      revision++
    }
    // A plant may be harvested or transplanted without moving the camera.
    if(crops.length&&(replanted(life?.garden?.beds)||revision===1)){
      garden.hits.clear()
      for(const o of crops)if(visible(o))write(garden,o,o.name==='Furrows'?surface.mud:surface.leaf)
      revision++
    }
    // Only the active instance buffers can intercept rain. Sawing an oak
    // down, switching a roof section or crossing a cell invalidates the list.
    let dirty=changed
    for(let i=0;i<trees.length;i++){
      const t=trees[i],stamp=t.count&&visible(t)?t.instanceMatrix.version:-1
      if(treeState[i*2]!==stamp||treeState[i*2+1]!==t.count)dirty=true
      treeState[i*2]=stamp
      treeState[i*2+1]=t.count
    }
    if(dirty){
      forest.hits.clear()
      broadleaf.hits.clear()
      for(const tree of trees)if(tree.count&&visible(tree)){
        write(tree.material.userData?.deciduous?broadleaf:forest,tree,surface.leaf)
      }
      revision++
    }
    // Refresh only the sparse first-hit grid when foliage thins. Evergreen
    // needles and lower vegetation are independent receivers.
    const fraction=Math.floor(Math.max(0,Math.min(loss,1))*64)/64
    if(fraction!==orchard.loss){
      orchard.loss=broadleaf.loss=fraction
      revision++
    }
    return revision
  }
  return {layers,refresh}
}
