import * as T from '/three/three.module.js'
import {mergeGeometries} from '/three/utils/BufferGeometryUtils.js'

// Bake only fixed offsets, in the local frame of the moving assembly. A
// drawer or a place setting can still move/hide independently of its base.
function combine(root,meshes,materials){
  const bins=new Map()
  for(const mesh of meshes){
    const {geometry,material,castShadow,receiveShadow}=mesh
    if(!mesh.visible||!mesh.isMesh||mesh.children.length||!geometry.index||
       !material.isMaterial||material.transparent||material.vertexColors||
       mesh.isSkinnedMesh||mesh.morphTargetInfluences||mesh.matrixWorld.determinant()<=0)continue
    const attrs=Object.keys(geometry.attributes).sort().join(',')
    if(attrs!=='normal,position,uv'&&attrs!=='normal,position')continue
    const key=[material.id,castShadow,receiveShadow,attrs,!!mesh.instanceColor].join(':')
    if(!bins.has(key))bins.set(key,[])
    bins.get(key).push(mesh)
  }
  const inverse=root.matrixWorld.clone().invert()
  for(const bin of bins.values()){
    if(bin.length===1)continue
    const first=bin[0]
    const pieces=[]
    let material=first.material
    if(first.instanceColor){
      if(!materials.has(material)){
        const tinted=material.clone()
        tinted.vertexColors=true
        materials.set(material,tinted)
      }
      material=materials.get(material)
    }
    for(const mesh of bin){
      const from=inverse.clone().multiply(mesh.matrixWorld)
      if(!mesh.isInstancedMesh){
        pieces.push(mesh.geometry.clone().applyMatrix4(from))
        continue
      }
      const matrix=new T.Matrix4(),color=new T.Color()
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        mesh.getColorAt(i,color)
        const geo=mesh.geometry.clone().applyMatrix4(matrix.premultiply(from))
        const rgb=new Float32Array(geo.attributes.position.count*3)
        for(let j=0;j<rgb.length;j+=3)color.toArray(rgb,j)
        geo.setAttribute('color',new T.BufferAttribute(rgb,3))
        pieces.push(geo)
      }
    }
    const geometry=mergeGeometries(pieces)
    if(!geometry)continue
    const merged=new T.Mesh(geometry,material)
    merged.castShadow=first.castShadow
    merged.receiveShadow=first.receiveShadow
    for(const mesh of bin)mesh.removeFromParent()
    root.add(merged)
  }
}

export function batchFurniture(parts){
  for(const part of parts){
    if(part.cook||part.hang)continue
    part.root.updateMatrixWorld(true)
    const moving=new Set([part.hinge,part.tin,part.meal])
    function batch(root){
      const meshes=[]
      function collect(group){
        for(const child of group.children){
          if(moving.has(child))batch(child)
          else if(child.isGroup&&child.visible)collect(child)
          else if(child.isMesh&&!child.isInstancedMesh)meshes.push(child)
        }
      }
      collect(root)
      combine(root,meshes)
    }
    batch(part.root)
  }
}

// The grain uses 21 different UV strips. Fold small sibling fittings back
// into a single draw with their original colours, normals and UVs. Leave
// vegetation, heavy scans and custom shaders in their spatial batches.
export function batchFittings(scene){
  const materials=new Map()
  scene.updateMatrixWorld(true)
  scene.traverse(parent=>{
    if(parent.children.length<2)return
    const boards=parent.children.filter(o=>o.isInstancedMesh&&o.instanceColor&&
      o.geometry.attributes.position.count*o.count<=2500&&
      (o.material.isMeshStandardMaterial||o.material.isMeshPhongMaterial)&&
      o.material.onBeforeCompile===T.Material.prototype.onBeforeCompile)
    if(boards.length>1)combine(parent,boards,materials)
  })
}
