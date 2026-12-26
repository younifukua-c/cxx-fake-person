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
    }
    // A full view forces buffer uploads for the gate and porch as well.
    renderer.render(scene,camera)
    for(const node of figures)node.traverseVisible(o=>{
      if(!o.isMesh||o.material.transparent)return
      changed.push([o,o.material])
      o.material=silhouette
    })
    for(const shadow of shadows)shadow.needsUpdate=true
    renderer.render(scene,camera)
  }finally{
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
