// Leave time for input and the loading animation on devices where the
// driver blocks during a large transfer. Also works on a background tab.
export async function yieldToFrame(){
  if(globalThis.scheduler?.yield)await scheduler.yield()
  else await new Promise(resolve=>setTimeout(resolve,0))
}

// A single scan can serve several materials and more than one map slot.
export async function uploadMaps(renderer,roots,uploaded){
  const maps=new Set()
  const materials=new Set()
  function collect(object){
    if(!object.material)return
    for(const mat of Array.isArray(object.material)?object.material:[object.material]){
      if(!mat||materials.has(mat))continue
      materials.add(mat)
      for(const map of Object.values(mat))if(map?.isTexture&&map.image?.width&&!uploaded.has(map))maps.add(map)
    }
  }
  for(const root of roots)root.traverse(collect)
  let last=performance.now()
  for(const map of maps){
    renderer.initTexture(map)
    uploaded.add(map)
    if(performance.now()-last>28){
      await yieldToFrame()
      last=performance.now()
    }
  }
}
