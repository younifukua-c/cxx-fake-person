import * as T from '/three/three.module.js'
import {W,H} from './lens.js'
import {project} from './estate-craft.js'
import {walkY} from '../core/walk-plane.js'
import {yardOrigin} from '../core/property-space.js'
import {isEyeBody} from './eye-body.js'

// Rain, shadows and haze are visual layers. A real window pane still
// blocks a hand, even though its glass deliberately writes no depth.
function solidGlass(object){
  if(object.name.endsWith(' transom'))return true
  for(let node=object.parent;node;node=node.parent)if(node.userData.windowId)return true
  return false
}

// Only cast on an actual gesture, against the last submitted scene. Large
// landscape batches are bounded first so a pointer move never scans the map.
export function eyeTarget(camera){
  const ray=new T.Raycaster(),ndc=new T.Vector2()
  const owners=new Map(),seen=new Set(),bounds=new T.Sphere()
  let list
  function attach(scene,renderer,nodes){
    list=renderer.renderLists.get(scene,0)
    owners.clear()
    for(const [id,node] of nodes)owners.set(node,id)
  }
  function hit(u,v){
    if(!list)return
    ray.setFromCamera(ndc.set(2*u/W-1,1-2*v/H),camera)
    ray.near=camera.near
    ray.far=3400
    let best
    seen.clear()
    for(const entries of [list.opaque,list.transmissive,list.transparent]){
      if(!entries)continue
      for(const {object,material} of entries){
        if(!object.isMesh||!object.visible||seen.has(object)||material.visible===false||
          material.transparent&&(!material.depthWrite||material.opacity<.45)&&!solidGlass(object))continue
        seen.add(object)
        const geo=object.geometry
        if(object.isInstancedMesh){
          if(!object.count||object.count>2400&&geo.attributes.position.count>1300)continue
          if(!object.boundingSphere)object.computeBoundingSphere()
        }else if(!geo.boundingSphere)geo.computeBoundingSphere()
        const sphere=object.boundingSphere??geo.boundingSphere
        if(sphere){
          bounds.copy(sphere).applyMatrix4(object.matrixWorld)
          if(bounds.distanceToPoint(ray.ray.origin)>ray.far||!ray.ray.intersectsSphere(bounds))continue
        }
        if(isEyeBody(camera,object))continue
        const first=ray.intersectObject(object,false)[0]
        if(first&&first.distance<ray.far){best=first;ray.far=first.distance}
      }
    }
    if(!best)return
    best.names=[]
    for(let obj=best.object;obj;obj=obj.parent){
      if(owners.has(obj))best.id=owners.get(obj)
      if(obj.name)best.names.push(obj.name)
      if(obj.name==='Courtyard'||obj.name==='Entry porch')best.yard=true
      if(obj.userData.windowId)best.windowId=obj.userData.windowId
      if(obj.userData.lightId)best.lightId=obj.userData.lightId
      if(obj.name.startsWith('Switch '))best.lightId=obj.name.slice(7)
    }
    const normal=best.face?.normal
    const upward=normal&&normal.clone().transformDirection(best.object.matrixWorld).y>.72
    const porch=best.names.includes('Entry porch')
    const floor=best.object.userData.flatSoil||upward&&Math.abs(best.point.y-(best.yard&&!porch?-21:0))<6
    if(floor){
      const [dx,dy]=best.yard?yardOrigin:[0,0]
      const zone=best.yard?'yard':'hall',x=best.point.x-dx
      best.floor={zone,local:[x,walkY(x,project(best.point)[1]-dy,zone)]}
    }
    return best
  }
  // Work gestures use the same local units as the river and tree tools.
  function point(u,v){
    const result=hit(u,v)
    if(!result)return [NaN,NaN]
    const [x,y]=project(result.point)
    return result.yard?[x-yardOrigin[0],y-yardOrigin[1]]:[x,y]
  }
  // A walking arm can expose the wall for a frame. Only the observe key
  // gets a small tolerance. Each sample still has to hit the person first,
  // and a nearer surface at the reticle must never be looked through.
  function sighted(){
    const x=W/2,y=H/2
    const centre=hit(x,y)
    if(centre?.id||!owners.size)return centre?.id
    if(centre?.windowId||centre?.lightId)return
    const depth=centre?.distance??Infinity
    let seen
    for(const [dx,dy] of [[-17,0],[17,0],[0,-21],[0,16]]){
      const candidate=hit(x+dx,y+dy)
      if(!candidate?.id||candidate.distance>=depth)continue
      if(seen&&seen!==candidate.id)return
      seen=candidate.id
    }
    return seen
  }
  return {hit,attach,point,sighted}
}
