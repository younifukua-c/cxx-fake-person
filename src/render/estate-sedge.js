import * as T from '/three/three.module.js'
import {depth} from './estate-craft.js'
import {noise} from './garden-craft.js'

// A tussock is folded, tapered geometry. Outer leaves bend under their
// weight. Inner shoots stand upright and take the most skylight.
function tussock(seed){
  const rng=noise(seed),points=[],colors=[],faces=[],uv=[]
  for(let i=0;i<24;i++){
    const yaw=2.4*i+rng()*.5,radial=Math.sqrt(rng())
    const dx=Math.cos(yaw),dz=Math.sin(yaw)
    const h=(1.15-.35*radial)*(.65+rng()*.43)
    const length=(.23+.83*radial)*(.48+rng()*.39)
    const thickness=.013+rng()*.029
    const gleam=.74+rng()*.38
    const foot=points.length/3
    for(let j=0;j<=4;j++){
      const t=j/4,d=.21*radial+length*t*(.25+.75*t)
      const y=h*t-.59*length*t**3
      const side=.09*t*Math.sin(yaw+t*1.9)
      const w=thickness*(1-t**2)
      const value=(.16+.79*t)*gleam
      for(const sign of [-1,1]){
        const off=side+sign*w
        points.push(dx*d+dz*off,y+sign*w*.49,dz*d-dx*off)
        colors.push(value*(.75+.39*t),value,value*.83)
        uv.push((sign+1)/2,t)
      }
      const a=foot+j*2
      if(j<4)faces.push(a,a+2,a+1)
      if(j<3)faces.push(a+1,a+2,a+3)
    }
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geom.setIndex(faces)
  geom.computeVertexNormals()
  return geom
}

export function sedges(a){
  a.surfaces.sedge??=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    roughness:.74,emissive:0x0f1105})
  const tufts=[tussock(17),tussock(128)]
  const palette=[0xb0b060,0xd7b963,0x889642,0x949d61,0xccbd83]
  const random=noise(821)
  return (parent,x,y,h,height,sprawl=1)=>{
    const tint=palette[Math.floor(random()*palette.length)]
    const size=height*sprawl
    const stem=a.piece(parent,tufts[random()>.5?1:0],'sedge',tint,x,h-2,y/depth,size,height,size,0,random()*6)
    const shadow=a.shade(parent,x,y/depth,size*1.9,size*1.65,h+.75)
    return {stem,shadow}
  }
}
