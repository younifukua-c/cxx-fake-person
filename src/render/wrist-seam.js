import {MathUtils,Quaternion,Vector3} from '/three/three.module.js'

// Blend the open end of a scanned wrist into the forearm. Samples are
// anchored on the neutral scan so a changing grip never accumulates twist.
export function wristSeam(mesh,limb,fitEdge){
  const {position,normal,palmRest}=mesh.geometry.attributes
  const {hand,sign}=limb
  const inverse=new Quaternion(),turn=new Quaternion(),point=new Vector3()
  const samples=[]
  for(let i=0;i<position.count;i++){
    const y=-palmRest.getY(i)
    if(y<=0)continue
    const x=palmRest.getX(i),z=palmRest.getZ(i)
    const fit=MathUtils.smoothstep(y,0,34)
    const angle=Math.atan2((x+y*.134)/21,(z+y*.254)/23)
    const edge=new Vector3(15*sign*Math.sin(angle),y,18*Math.cos(angle))
    const rest=new Vector3(sign*x,y,z).lerp(edge,fit)
    const p0=new Vector3().fromBufferAttribute(position,i)
    const n0=new Vector3().fromBufferAttribute(normal,i)
    const n=n0.clone()
    fitEdge?.(rest,n,{angle,fit,y,sign})
    samples.push({i,rest,fit,n,p0,n0})
  }
  function apply(){
    inverse.copy(hand.quaternion).invert()
    if(hand.scale.z<0){inverse.x*=-1;inverse.y*=-1}
    for(const {i,rest,fit,n} of samples){
      turn.identity().slerp(inverse,fit)
      point.copy(rest).applyQuaternion(turn)
      position.setXYZ(i,point.x,point.y,point.z)
      point.copy(n).applyQuaternion(turn)
      normal.setXYZ(i,point.x,point.y,point.z)
    }
    position.needsUpdate=normal.needsUpdate=true
  }
  apply.restore=()=>{
    for(const {i,p0,n0} of samples){
      position.setXYZ(i,p0.x,p0.y,p0.z)
      normal.setXYZ(i,n0.x,n0.y,n0.z)
    }
    position.needsUpdate=normal.needsUpdate=true
  }
  return apply
}
