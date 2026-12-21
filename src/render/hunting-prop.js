import * as T from '/three/three.module.js'

// A small, fixed stage prop. All surfaces follow the same hand carry point.
export function huntingProp(parent){
  const walnut=new T.MeshStandardMaterial({color:0x784224,roughness:.65})
  const steel=new T.MeshStandardMaterial({color:0x48474b,metalness:.32,roughness:.39})
  const trim=new T.MeshStandardMaterial({color:0xc3985d,metalness:.12})
  function part(shape,finish,x=0,y=0,z=0){
    const mesh=new T.Mesh(shape,finish)
    mesh.position.set(x,y,z)
    parent.add(mesh)
    return mesh
  }
  function profile(points,width,finish){
    const contour=new T.Shape(points.map(p=>new T.Vector2(...p)))
    const shape=new T.ExtrudeGeometry(contour,{depth:width,bevelSize:3,bevelThickness:3,bevelSegments:2})
    part(shape,finish,0,0,-width/2)
  }
  profile([[-228,14],[-178,19],[-118,19],[-89,10],[-52,12],[-52,-6],[-103,-8],[-174,-31],[-228,-38]],28,walnut)
  profile([[-236,15],[-228,15],[-228,-38],[-236,-40]],28,steel)
  profile([[-56,20],[32,20],[34,-7],[-57,-10]],31,steel)
  profile([[34,11],[149,10],[143,-3],[122,-6],[35,-7]],27,walnut)
  for(const [x,y,z,length,r,finish] of [[160,19,0,270,9,steel],[160,25,4,267,1.4,trim],[136,12,0,7,15,steel]]){
    part(new T.CylinderGeometry(r,r,length,12),finish,x,y,z).rotation.z=Math.PI/2
  }
  part(new T.TorusGeometry(13,3,7,16),steel,-21,-16).scale.x=1.65
  for(const x of [-44,14])part(new T.SphereGeometry(4,8,6),trim,x,6,18)
}
