import {Matrix3,Vector3} from '/three/three.module.js'

const anchors=new WeakMap()
const offset=new Vector3(),along=new Vector3(),across=new Vector3()
const normalMatrix=new Matrix3()

// The rest coordinates are measured from each fingerprint centre. Keep
// only a small area of the fleshy side, excluding the nail and the web.
function locate(pad,digit,faces){
  let best=Infinity,index
  const samples=[]
  for(let i=0;i<pad.count;i++){
    if(pad.getW(i)!==digit||pad.getZ(i)>-2)continue
    const x=pad.getX(i),y=pad.getY(i),r2=x*x+y*y
    if(r2>9)continue
    const score=r2+.1*(pad.getZ(i)+5)**2
    if(score<best){best=score;index=i}
    samples.push(i)
  }
  if(index===undefined)return
  const x=pad.getX(index),y=pad.getY(index)
  const basis=samples.map(i=>({i,x:pad.getX(i)-x,y:pad.getY(i)-y}))
  // Aim just inside the adjacent face. A ray through a shared edge can
  // miss every triangle after conversion to and from camera space.
  for(let k=0;k<(faces?.length??0);k+=3){
    if(faces[k]!==index&&faces[k+1]!==index&&faces[k+2]!==index)continue
    const face=faces.slice(k,k+3)
    if(face.every(i=>pad.getW(i)===digit&&pad.getZ(i)<-2))return {index,basis,face}
  }
  return {index,basis}
}

function visibleScan(node){
  if(!node.visible)return
  if(node.isMesh&&node.geometry.attributes.padRest&&node.material.visible!==false)return node
  for(const child of node.children){
    const skin=visibleScan(child)
    if(skin)return skin
  }
}

function padAnchor(mesh,digit){
  const {padRest}=mesh.geometry.attributes
  if(!anchors.has(padRest))anchors.set(padRest,new Map())
  const cache=anchors.get(padRest)
  if(!cache.has(digit))cache.set(digit,locate(padRest,digit,mesh.geometry.index?.array))
  return cache.get(digit)
}

// A sleeve may hide the complete scan. Pose checks do not have to update
// world matrices or reconstruct the normal until the lens actually moves.
export function palmScan(hand,digit=3){
  if(!hand||!Number.isInteger(digit)||digit<1||digit>6)return
  for(let parent=hand.parent;parent;parent=parent.parent)if(!parent.visible)return
  const mesh=visibleScan(hand)
  if(mesh?.geometry.attributes.normal&&padAnchor(mesh,digit))return mesh
}

// Reconstruct the current surface normal over several adjacent triangles.
// Finger flex runs on the GPU, so the undeformed scan normal alone can
// point the camera at the side of a curled finger. Only the indices persist.
export function palmTarget(hand,digit=3){
  const mesh=palmScan(hand,digit)
  if(!mesh)return
  const {index,basis,face}=padAnchor(mesh,digit)
  const point=mesh.getVertexPosition(index,new Vector3())
  const normal=new Vector3().fromBufferAttribute(mesh.geometry.attributes.normal,index)
  across.set(0,0,0)
  along.set(0,0,0)
  for(const {i,x,y} of basis){
    mesh.getVertexPosition(i,offset).sub(point)
    across.addScaledVector(offset,x)
    along.addScaledVector(offset,y)
  }
  offset.crossVectors(across,along)
  if(offset.lengthSq()>1e-10)normal.copy(offset.multiplyScalar(normal.dot(offset)<0?-1:1))
  if(face){
    point.multiplyScalar(.94)
    for(const i of face)if(i!==index)point.addScaledVector(mesh.getVertexPosition(i,offset),.03)
  }
  mesh.updateWorldMatrix(true,false)
  point.applyMatrix4(mesh.matrixWorld)
  normal.applyNormalMatrix(normalMatrix.getNormalMatrix(mesh.matrixWorld))
  if(normal.lengthSq()>0&&Number.isFinite(point.lengthSq()))return {mesh,index,point,normal}
}
