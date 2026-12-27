import * as T from '/three/three.module.js'
import {garmentFlex} from './garment-flex.js'

const {clamp,lerp,smoothstep}=T.MathUtils

// A study has its own tailored hem, often considerably longer than the
// daily coat. Fit in the pelvis frame, after tailoring and before rendering.
// Only the front panel follows the knees. The centre placket interpolates
// between thighs so a stride never splits it into two separate halves.
function panel(node,{pelvis,limbs}){
  const {geometry}=node
  const pos=geometry.attributes.position
  const hem=[]
  for(let i=0;i<pos.count;i++)if(pos.getY(i)<165&&pos.getZ(i)>-10)hem.push(i)
  const rest=new Float32Array(hem.length*3)
  const point=new T.Vector3(),into=new T.Matrix4(),out=new T.Matrix4()
  let changed=false
  function finish(){
    pos.needsUpdate=true
    geometry.computeVertexNormals()
    node.userData.fitButtons?.()
  }
  function reset(refitting=false){
    if(!changed)return
    for(let j=0;j<hem.length;j++){
      pos.setXYZ(hem[j],rest[3*j],rest[3*j+1],rest[3*j+2])
    }
    changed=false
    if(!refitting)finish()
  }
  function drape(refitting=false){
    const [right,left]=limbs
    const a=-right.thigh.rotation.x,b=-left.thigh.rotation.x
    if(Math.max(a,b)<.12)return
    node.updateWorldMatrix(true,false)
    into.copy(pelvis.matrixWorld).invert().multiply(node.matrixWorld)
    out.copy(into).invert()
    for(let j=0;j<hem.length;j++){
      const i=hem[j]
      point.fromBufferAttribute(pos,i).toArray(rest,3*j)
      const front=smoothstep(point.z,-10,69)
      point.applyMatrix4(into)
      const side=smoothstep(point.x,-54,54)
      const bend=clamp(lerp(a,b,side),0,Math.PI*.5)
      const lift=front*smoothstep(bend,.12,1.46)
      if(!lift)continue
      const height=lerp(right.thigh.position.y,left.thigh.position.y,side)
      const radius=lerp(right.thigh.scale.z,left.thigh.scale.z,side)*87
      const excess=Math.max(0,height+radius+12-point.y)
      const sweep=excess*lift
      point.y+=sweep*(1-.15*Math.cos(bend))
      point.z+=sweep*.64
      point.applyMatrix4(out)
      pos.setXYZ(i,point.x,point.y,point.z)
    }
    changed=true
    if(!refitting)finish()
  }
  return {reset,drape}
}

export function lapCloth({coat,rig}){
  const shirt=rig.spine.children.find(o=>o.userData.part==='shirt')
  const garment=coat&&panel(coat,rig),lining=shirt&&panel(shirt,rig)
  const cloth=coat&&garmentFlex(coat,rig.spine)
  return {
    reset(refitting){cloth?.restore(refitting);garment?.reset(refitting);lining?.reset()},
    update(released){
      if(!released){
        // The coat's final fold pass updates its normals. The shirt is
        // fitted separately and still needs its own button anchors.
        garment?.drape(true)
        cloth?.fit(rig.limbs,rig.spine.rotation.x)
        coat?.userData.fitButtons?.()
      }
      if(released||shirt?.userData.underShell)lining?.drape()
    }
  }
}
