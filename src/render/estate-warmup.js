import {wearRain} from './wet-clothing.js'
import {valleyOffset} from '../core/valley-space.js'
import {minEstateScale} from './manor-camera.js'

// Build strike samples after the meshes load, without running the
// household, advancing actions or reading a save. Only visuals change.
export function prepareGrounds(trees,weather,lamps){
  return ()=>{
    // Fitting switches adds the per-lamp attribute to the bridge glass.
    // The mixed stand at the trail end also allocates instance colours
    // for conifers, which are absent in the initial hall window.
    lamps.prepare({},[],0)
    const trailEnd=valleyOffset+1480
    trees(trailEnd,160,minEstateScale)
    weather.step(0,trailEnd,160,.3,false,.82)
    weather.finish()
  }
}

// Exercise the real instanced materials and vertex layouts beyond the hall.
// Restrict raster cost to the loading pass. Neither the player's camera nor
// the visible render target resolution changes when the journey starts.
export function primeRoute(renderer,scene,camera,canvas){
  if(!camera.isOrthographicCamera)return renderer.render(scene,camera)
  const route=camera.clone()
  Object.assign(route,{left:-1300,right:valleyOffset+5840,top:1800,bottom:-2700})
  route.updateProjectionMatrix()
  // The shadow camera remains near the hall. Draw the first real depth
  // variants for foliage and skinned livestock outside its light frustum.
  const borrowed=[]
  scene.traverseVisible(o=>{
    if(o.castShadow&&o.frustumCulled&&(o.customDepthMaterial||o.isSkinnedMesh)){
      borrowed.push(o)
      o.frustumCulled=false
    }
  })
  try{
    renderer.setViewport(0,0,640,180)
    renderer.render(scene,route)
  }finally{
    for(const o of borrowed)o.frustumCulled=true
    renderer.setViewport(0,0,canvas.width,canvas.height)
  }
}

// WebGLRenderer.compileAsync only links the colour pass. The depth pass
// also depends on instancing, skinning, morphs and visibility materials.
// Borrow actual meshes before the simulation starts, then put them back.
export async function primeEstate(renderer,scene,camera,canvas,figures,silhouette){
  const previous=figures.map(node=>[node.parent,node.position.clone(),node.scale.clone(),node.visible])
  const changed=[]
  const shadows=[]
  scene.traverse(o=>{if(o.isLight&&o.castShadow)shadows.push(o.shadow)})
  try{
    renderer.setSize(canvas.width,canvas.height,false)
    for(const [i,node] of figures.entries()){
      scene.add(node)
      node.visible=true
      node.position.set(650+i*220,0,1190)
      node.scale.setScalar(.18)
      wearRain(node,{id:i},0)
    }
    primeRoute(renderer,scene,camera,canvas)
    for(const node of figures)node.traverseVisible(o=>{
      if(!o.isMesh||o.material.transparent)return
      changed.push([o,o.material])
      o.material=silhouette
    })
    // The silhouette uses exactly the same lights and poses as primeRoute.
    if(camera.isOrthographicCamera)renderer.setViewport(0,0,640,180)
    renderer.render(scene,camera)
  }finally{
    if(camera.isOrthographicCamera)renderer.setViewport(0,0,canvas.width,canvas.height)
    for(const [mesh,material] of changed)mesh.material=material
    figures.forEach((node,i)=>{
      const [home,position,scale,visible]=previous[i]
      home.add(node)
      node.position.copy(position)
      node.scale.copy(scale)
      node.visible=visible
    })
    for(const shadow of shadows)shadow.needsUpdate=true
  }
  // Do not block the UI thread while the first real depth maps and vertex
  // buffers reach the device. The next visible draw uses the player's lens.
  const gl=renderer.getContext()
  const done=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!done)return
  try{
    gl.flush()
    const deadline=performance.now()+2500
    while(gl.clientWaitSync(done,0,0)===gl.TIMEOUT_EXPIRED&&performance.now()<deadline){
      await new Promise(resolve=>setTimeout(resolve,8))
    }
  }finally{gl.deleteSync(done)}
}
