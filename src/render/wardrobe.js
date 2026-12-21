import * as T from '/three/three.module.js'

// Raised surfaces use the same textile samples as the turnaround. Each strip
// follows the torso, in model coordinates measured from the crown.
export function fieldCoat(spine,texture){
  function ribbon(rows,tint){
    const positions=[],uv=[],faces=[]
    for(const [x,y,z,half,depth,u,v,spread] of rows){
      const i=positions.length/3
      for(const side of [-1,1]){
        positions.push(x+side*half,576-y,z+side*depth)
        uv.push((u+side*spread)/1254,1-v/1254)
      }
      if(i)faces.push(i-2,i-1,i,i,i-1,i+1)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(faces)
    spine.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,color:tint,side:T.DoubleSide})))
  }
  // Shearling turns over at the shoulder and narrows to the lapel points.
  for(const s of [-1,1]){
    ribbon([
      [54*s,157,-41,12,-8*s,227+s*52,178,8],
      [65*s,168,-14,22,-7*s,227+s*60,191,13],
      [74*s,183,15,24,-7*s,227+s*64,205,15],
      [77*s,202,41,26,-11*s,227+s*66,214,17],
      [78*s,227,65,24,-12*s,227+s*71,225,16],
      [82*s,248,76,19,-10*s,227+s*73,235,13],
      [94*s,261,68,4,-3*s,227+s*81,241,4]
    ],0xffebcf)
  }
  ribbon([
    [95,211,-8,13,-5,311,245,9],
    [83,227,55,13,-8,300,257,10],
    [61,269,80,15,-8,277,289,11],
    [26,318,101,16,-3,250,320,14],
    [10,340,101,15,-1,238,337,13],
    [-20,381,98,15,2,205,382,11],
    [-62,433,84,15,7,165,433,10],
    [-96,486,57,13,14,128,482,9],
    [-113,519,9,6,17,121,493,7]
  ],0xd5c5b4)
}
