import * as T from '/three/three.module.js'
import {estateTrees} from '../core/woodland.js'
import {fruitTrees} from '../core/orchard.js'
import {leafSites} from '../core/leaf-sites.js'
import {forestSpecimens} from './forest-specimens.js'

// Read one attachment per blade on the original crown, before proximity
// switches between its coarse and folded meshes. Never read a camera LOD.
function attachments(geometry){
  const attr=geometry.attributes.leafBase,list=[]
  let previous
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i)
    if(previous&&x===previous[0]&&y===previous[1]&&z===previous[2])continue
    if(attr.getW(i)>0)list.push(previous=[x,y,z,attr.getW(i)])
  }
  return list
}

export function litterSites(a,yard){
  const forest=forestSpecimens(a),edges={}
  for(const kind of ['maple','oak','birch']){
    const [geo,mat]=forest[kind].parts[1]
    leafSites(kind,attachments(geo))
    edges[kind]=mat.alphaMap
  }
  const pose=new T.Matrix4(),point=new T.Vector3()
  for(const tree of estateTrees){
    if(tree.elm==null)continue
    const root=a.farmElms[tree.elm],rows=[]
    for(const mesh of root.children){
      if(mesh.material?.userData.deciduous!=='elm')continue
      edges.elm=mesh.material.alphaMap
      const cluster=attachments(mesh.geometry)
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,pose)
        const e=pose.elements,s=pose.getMaxScaleOnAxis()*root.scale.x
        for(const [x,y,z,l] of cluster){
          point.set(x,y,z).applyMatrix4(pose).multiply(root.scale).applyQuaternion(root.quaternion)
          rows.push([...point,s*l,e[12]+71*x,e[13]+71*y,e[14]+71*z])
        }
      }
    }
    leafSites(tree.id,rows)
  }
  for(const tree of fruitTrees){
    const root=yard.getObjectByName(tree.label),rows=[]
    for(const mesh of root?.children??[]){
      if(mesh.material?.userData.deciduous!=='orchard')continue
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,pose)
        point.setFromMatrixPosition(pose)
        rows.push([...point,pose.getMaxScaleOnAxis()])
      }
    }
    leafSites(tree.id,rows)
  }
  return edges
}
