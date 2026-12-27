import * as T from '/three/three.module.js'
import {W,H} from './lens.js'
import {publishPlanPick,closeBodyScale} from './plan-body-hit.js'

// Use the final draw list, including cut walls, hidden sleeves and the actual
// pose of the fingers. The cast is returned to its cache after rendering, so
// use the matrices from that frame without updating its new parents.
export function planSurface(){
  const ray=new T.Raycaster(),point=new T.Vector2()
  const bounds=new T.Sphere(),hits=[]
  let camera,list,owners,last
  function distance(object,limit){
    const geometry=object.geometry
    if(!geometry.boundingSphere)geometry.computeBoundingSphere()
    if(!object.isInstancedMesh){
      bounds.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld)
      if(!ray.ray.intersectsSphere(bounds))return
    }
    ray.far=limit
    hits.length=0
    object.raycast(ray,hits)
    let best
    for(const hit of hits){
      if(best&&best.distance<=hit.distance)continue
      if(object.material.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0))continue
      best=hit
    }
    return best
  }
  function resolve(u,v){
    point.set(2*u/W-1,1-2*v/H)
    ray.setFromCamera(point,camera)
    ray.near=camera.near
    let nearest,subject
    const blockers=[]
    for(const items of [list.opaque,list.transmissive,list.transparent]){
      if(!items)continue
      for(const {object,material} of items){
        if(!object.isMesh||!material.colorWrite||material.opacity<.15||object.count===0)continue
        let owner=object
        while(owner&&!owners.has(owner))owner=owner.parent
        if(!owner){
          // Glass, rain, particles and distant alpha cards do not form
          // solid occluders. Defer the room until there is an actor hit.
          if(material.depthWrite&&!material.transparent&&!material.alphaTest)blockers.push(object)
          continue
        }
        const hit=distance(object,nearest?.distance??camera.far)
        if(hit){nearest=hit;subject=owners.get(owner)}
      }
    }
    if(!nearest)return null
    for(const mesh of blockers)if(distance(mesh,nearest.distance-.01))return null
    return {person:subject,height:nearest.point.y}
  }
  function read(u,v){
    if(!last||Math.abs(last.u-u)>1e-5||Math.abs(last.v-v)>1e-5)last={u,v,result:resolve(u,v)}
    return last.result
  }
  return (renderer,scene,view,scale,figures)=>{
    last=null
    if(!(scale>0)||!renderer.renderLists){
      publishPlanPick()
      return
    }
    camera=view
    list=renderer.renderLists.get(scene,0)
    owners=figures
    publishPlanPick(read,scale>=closeBodyScale)
  }
}
