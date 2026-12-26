import * as T from '/three/three.module.js'

// compileAsync normally covers only the colour pass. Submit the depth
// programs as a batch too, so the first shadow draw needn't link each
// variation in sequence. Keep the real vertices, skin and instance flags.
function sample(mesh,material){
  const view=Object.create(mesh)
  view.children=[]
  view.material=material
  return view
}

export function compileSilhouettes(renderer,figures,camera,estate,silhouette){
  const masks=new T.Group()
  for(const root of figures)root.traverse(mesh=>{
    if(mesh.isMesh&&!mesh.material.transparent)masks.children.push(sample(mesh,silhouette))
  })
  return renderer.compileAsync(masks,camera,estate)
}

export function shadowPrograms(renderer,estate,camera){
  const variants=new Map()
  const target=new T.WebGLRenderTarget(1,1)
  const lightScene=new T.Scene()
  // The shadow pass uses linear output with the estate lights but no fog.
  lightScene.children=estate.children
  function collect(group,mesh,material){
    const custom=mesh.customDepthMaterial
    const side=material.shadowSide??[T.BackSide,T.FrontSide,T.DoubleSide][material.side]
    const {morphAttributes:morph}=mesh.geometry
    const key=[custom?.id,side,material.map?.channel,material.alphaMap?.channel,material.alphaTest>0,
      material.displacementMap?.channel,!!mesh.isSkinnedMesh,!!mesh.isInstancedMesh,!!mesh.instanceColor,
      morph.position?.length,morph.normal?.length,morph.color?.length].join('/')
    if(variants.has(key))return
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side,
      map:material.map??null,alphaMap:material.alphaMap??null,alphaTest:material.alphaTest,
      displacementMap:material.displacementMap??null})
    if(custom){
      depth.onBeforeCompile=custom.onBeforeCompile
      depth.customProgramCacheKey=()=>custom.customProgramCacheKey()
    }
    variants.set(key,depth)
    group.children.push(sample(mesh,depth))
  }
  function compile(roots){
    const group=new T.Group()
    for(const root of roots)root.traverse(mesh=>{
      if(mesh.castShadow&&mesh.isMesh)for(const mat of [mesh.material].flat())collect(group,mesh,mat)
    })
    if(!group.children.length)return
    const previous=renderer.getRenderTarget()
    try{
      renderer.setRenderTarget(target)
      return renderer.compileAsync(group,camera,lightScene)
    }finally{renderer.setRenderTarget(previous)}
  }
  function dispose(){
    for(const depth of variants.values())depth.dispose()
    target.dispose()
  }
  return {compile,dispose}
}
