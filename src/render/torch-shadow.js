import * as T from '/three/three.module.js'

// Cutaways only affect the player's sight line. Keep the individual wall
// panels in the beam's depth pass so that gaps and sliding doors still work.
function partitions(scene,plaster,light){
  const pieces=[]
  scene.traverse(o=>{
    for(const panel of o.userData.beamStops??[])pieces.push({parent:o,panel})
    if(!o.isInstancedMesh||o.material!==plaster||o.parent.userData.beamStops)return
    for(let i=0;i<o.count;i++){
      const panel=new T.Matrix4()
      o.getMatrixAt(i,panel)
      pieces.push({parent:o.parent,panel})
    }
  })
  const blank=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide})
  const mask=new T.InstancedMesh(new T.BoxGeometry(),blank,pieces.length)
  mask.name='Torch • sectioned partitions'
  mask.visible=false
  mask.castShadow=true
  mask.frustumCulled=false
  mask.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mask)
  let used=0
  mask.onBeforeShadow=(_renderer,_mesh,_view,camera)=>{
    mask.count=camera===light.shadow.camera?used:0
  }
  mask.onAfterShadow=()=>{mask.count=0}
  const world=new T.Matrix4(),inverse=new T.Matrix4()
  const bounds=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5))
  const line=new T.Ray(),hit=new T.Vector3(),aim=new T.Vector3()
  return active=>{
    mask.visible=false
    if(!active)return
    let nearest=light.distance
    used=0
    aim.subVectors(light.target.position,light.position).normalize()
    for(const {parent,panel} of pieces){
      parent.updateWorldMatrix(true,false)
      world.multiplyMatrices(parent.matrixWorld,panel)
      if(!parent.visible||parent.parent?.visible===false)mask.setMatrixAt(used++,world)
      // Meter the centre for near-wall brightness. Never truncate the
      // whole cone to that distance. The shadow map tests each fragment.
      line.set(light.position,aim).applyMatrix4(inverse.copy(world).invert())
      if(line.intersectBox(bounds,hit)){
        nearest=Math.min(nearest,hit.applyMatrix4(world).distanceTo(light.position))
      }
    }
    mask.visible=used>0
    if(used)mask.instanceMatrix.needsUpdate=true
    return nearest
  }
}

export function torchShadow(scene,plaster,light){
  light.castShadow=true
  const {shadow}=light
  shadow.mapSize.set(768,768)
  shadow.camera.near=2.5
  shadow.normalBias=.28
  shadow.bias=-.000025
  shadow.radius=1.35
  shadow.autoUpdate=false
  shadow.needsUpdate=true
  const meter=partitions(scene,plaster,light)
  return active=>{
    const distance=meter(active)
    // Keep the shader variant and one fixed map through toggles. Sleeping
    // lights never traverse the scene after the initial depth warmup.
    shadow.needsUpdate=active||!shadow.map
    light.intensity=active?Math.min(530000,distance*distance*5.2):0
  }
}
