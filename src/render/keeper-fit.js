import * as T from '/three/three.module.js'

// Keep the head bone, gait and interaction coordinates in rig units.
// Scaling the registered head ensemble about the rim contact preserves
// the lip target used by cup-motion through every animated head turn.
// Sources have different hair volumes and chin heights. Calibrated against
// the same dressed body, measured from the soles through the crown.
const fits={
  zhou:[.765,.748,.745],dad:[.836,.78,.79],
  mom:[.798,.776,.78],gu:[.805,.743,.764]
}
const lip=new T.Vector3(0,15,88)

export function keeperHair(geometry,normals){
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  const material=new T.MeshPhongMaterial({
    vertexColors:true,side:T.DoubleSide,specular:0x151413,shininess:24
  })
  const hair=new T.Mesh(geometry,material)
  hair.receiveShadow=hair.castShadow=true
  return hair
}

export function fittedHead(neck,id){
  if(!fits[id])return neck
  const root=new T.Group()
  root.name=id==='zhou'?'keeper-head-fit':id+'-head-fit'
  root.scale.fromArray(fits[id])
  root.position.copy(lip).multiply(root.scale).negate().add(lip)
  neck.add(root)
  neck.userData.keeperFit=root.scale
  return root
}

// The folded coat keeps its real size. Snug the hood around the new
// head only as it is pulled over the hair, retaining room at the collar.
const shift=new T.Vector3()
export function fitHood(hood,neck,amount){
  hood.scale.setScalar(1)
  const scale=neck?.userData.keeperFit
  if(!scale||!amount)return
  hood.scale.lerp(scale,amount*.65)
  shift.copy(lip).multiply(scale).negate().add(lip)
  hood.position.addScaledVector(shift.applyQuaternion(neck.quaternion),amount*.8)
}
