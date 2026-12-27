import * as T from '/three/three.module.js'
import {grade} from './estate-grade.js'
import {depth,vertical} from './estate-craft.js'
import {onEstate} from '../core/property-space.js'
import {feet} from '../core/walk-plane.js'

export function actorVisibility(){
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),body=new T.Sphere(new T.Vector3(),232)
  const silhouette=new T.MeshLambertMaterial({color:0x362e28,side:T.DoubleSide})
  function update(camera){
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  function visible(p){
    if(p.absent||p.visibility===0||!p.bed&&p.private)return false
    if(p.onLoft||p.active?.ladder)return true
    const [x,y]=onEstate(p.zone,p.x,feet(p))
    const level=grade(x,y,p.zone)
    body.center.set(x,level+110+(p.active?.treeClimb?.lift??0),(y+level*vertical)/depth)
    return frustum.intersectsSphere(body)
  }
  // Preserve depth and illumination beyond the viewer's perception.
  function mask(nodes,people,masked){
    nodes.forEach((node,i)=>{
      if(!node.visible||people[i].arriving||!(people[i].visibility<.42))return
      node.traverseVisible(o=>{
        if(!o.isMesh||o.material.transparent)return
        masked.push([o,o.material])
        o.material=silhouette
      })
    })
  }
  return {update,visible,mask,silhouette}
}
