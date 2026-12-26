import * as T from '/three/three.module.js'

// 连裁裤管和四条滚边使用同一条膝线。按量体后的站姿绑定，裤脚刚性跟随
// 小腿，膝窝渐弯。以角度插值保留弯膝处的厚度，避免矩阵线性混合压扁。
export function bindTrouserLeg(thigh,shin){
  if(!thigh.userData.cuff)return
  const knee=shin.position.clone()
  const rest=shin.quaternion.clone(),inverse=rest.clone().invert()
  const pieces=[]
  for(const {geometry} of thigh.children){
    if(!geometry)continue
    const {position,normal}=geometry.attributes
    geometry.computeBoundingBox()
    if(geometry.boundingBox.min.y>=knee.y)continue
    const vertices=[]
    for(let i=0;i<position.count;i++){
      const offset=new T.Vector3().fromBufferAttribute(position,i).sub(knee)
      const weight=1-T.MathUtils.smoothstep(offset.y,-119,119)
      if(weight>0)vertices.push({i,weight,offset,n:new T.Vector3().fromBufferAttribute(normal,i)})
    }
    pieces.push({geometry,vertices})
  }
  const previous=rest.clone(),delta=new T.Quaternion(),bend=new T.Quaternion(),v=new T.Vector3()
  function turn(rotation){
    if(previous.equals(rotation))return
    previous.copy(rotation)
    delta.copy(rotation).multiply(inverse)
    for(const {geometry,vertices} of pieces){
      const {position,normal}=geometry.attributes
      for(const {i,weight,offset,n} of vertices){
        bend.identity().slerp(delta,weight)
        v.copy(offset).applyQuaternion(bend).add(knee)
        position.setXYZ(i,v.x,v.y,v.z)
        v.copy(n).applyQuaternion(bend)
        normal.setXYZ(i,v.x,v.y,v.z)
      }
      position.needsUpdate=normal.needsUpdate=true
      geometry.boundingBox=null
      geometry.computeBoundingSphere()
    }
  }
  return {pose:()=>turn(shin.quaternion),reset:()=>turn(rest)}
}
