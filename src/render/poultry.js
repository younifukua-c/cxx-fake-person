import * as T from '/three/three.module.js'
import {poultryPose} from '../core/livestock.js'

// Both scans face +Z. Normalise once per species. Skinning preserves
// the scan, UV seams and normals during each strike and in its shadow.
export function poultryGeometry(mesh){
  const g=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
  g.computeBoundingBox()
  const c=g.boundingBox.getCenter(new T.Vector3())
  const h=g.boundingBox.max.y-g.boundingBox.min.y
  g.translate(-c.x,-g.boundingBox.min.y,-c.z).scale(1/h,1/h,1/h)
  const indices=[],weights=[],p=g.attributes.position
  const smooth=T.MathUtils.smoothstep
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const body=smooth(y,.12,.31)
    const neck=smooth(y,.44,.7)*smooth(z,.012,.22)
    // The underside of the mallard bill is already below the cheek.
    // Keep the whole tip rigid through the final part of the peck.
    const head=neck*smooth(y,.65,.735)
    indices.push(x>0?1:2,3,4,5)
    weights.push(1-body,body-neck,neck-head,head)
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  return g
}

export function poultry(parent,b,geometry,material){
  const model=new T.SkinnedMesh(geometry,material)
  model.castShadow=model.receiveShadow=true
  function joint(p,name,y=0,z=0){
    const bone=new T.Bone()
    bone.name=name
    bone.position.set(0,y,z)
    p.add(bone)
    return bone
  }
  const base=joint(model,'Root'),left=joint(base,'Left foot'),right=joint(base,'Right foot')
  const body=joint(base,'Breast',.23,.01)
  const neck=joint(body,'Neck',.335,.178)
  const head=joint(neck,'Bill',.248,.113)
  model.bind(new T.Skeleton([base,left,right,body,neck,head]))
  // Leave room for the bill beyond the scan's resting bounds when bent.
  model.boundingSphere=new T.Sphere(new T.Vector3(0,.46,.09),.95)
  model.scale.setScalar(b.h)
  parent.add(model)
  const pitch=b.duck?[.61,1.142,-.672]:[.694,1.255,-.70]
  return (time,age,drink)=>{
    const pose=drink??poultryPose(b,age)
    const {walk,step,neck:peck}=pose
    const sway=Math.sin(step)*walk
    const look=Math.sin(time*.82+b.x)*(1-peck)*(1-walk)
    parent.position.set(pose.x,3,pose.z)
    parent.rotation.y=pose.yaw
    // Recover forward while lifted, then sweep back through half the
    // stride to counter the root translation while this foot is planted.
    left.position.set(0,.084*Math.max(sway,0),-walk*.128*Math.cos(step))
    right.position.set(0,.084*Math.max(-sway,0),-left.position.z)
    body.position.y=.23+.024*Math.abs(sway)
    body.rotation.set(peck*pitch[0],0,sway*(b.duck?.11:.055))
    neck.rotation.set(peck*pitch[1]+look*.054+sway*.08,look*.165,0)
    head.rotation.set(peck*pitch[2]-sway*.09,look*.11,look*.069)
  }
}
