import * as T from '/three/three.module.js'

// One receiver, near the middle of each midrib. The column solver needs
// only that point, while every vertex of the blade must sample the same
// texel. Sharing the point prevents one edge from jumping before the other.
export function bladeContacts(geometry,stride,base,tip){
  const {position,leafBase}=geometry.attributes
  const centers=new T.BufferAttribute(new Float32Array(3*position.count),3)
  const site=new T.Vector3(),end=new T.Vector3(),sites=[]
  for(let i=0;i<position.count;){
    if(leafBase.getW(i)===0){i++;continue}
    site.fromBufferAttribute(position,i+base).lerp(end.fromBufferAttribute(position,i+tip),.58)
    sites.push(...site)
    for(let j=0;j<stride;j++)centers.setXYZ(i+j,site.x,site.y,site.z)
    i+=stride
  }
  geometry.setAttribute('leafCenter',centers)
  geometry.userData.rainSites=new T.Float32BufferAttribute(sites,3)
}

// Solitary instanced blades are aligned to the positive local Z axis.
export function bladeContact(geometry,height){
  geometry.userData.rainSites=new T.Float32BufferAttribute([0,height,.58],3)
  return geometry
}
