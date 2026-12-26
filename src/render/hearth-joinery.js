import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'
import {noise} from './garden-craft.js'

// A single continuous board from the native scan. One scene unit = 8 mm.
// Short parts take different lengths of the stock, never an entire resized plank.
const pixels=8192*8/2000,stockWidth=896
const block=new T.BoxGeometry(1,1,1,3,3,3)
const corner=new T.Vector3(),half=new T.Vector3(),bevel=new T.Vector3()

export function oakWork(a,parent,seed){
  if(!a.surfaces.hearthOak){
    const oak=surface('casement',{normal:.31,rough:.82})
    oak.name='Hearth window • rubbed oak'
    oak.color.setRGB(5.35,5.88,6.1)
    oak.vertexColors=true
    a.surfaces.hearthOak=oak
  }
  const rng=noise(seed),xyz=[],normals=[],colors=[],uv=[],tri=[]
  function rail(x,y,z,w,h,d,tint,radius=.32,vertical=h>w){
    const size=[w,h,d],long=vertical?1:0
    const r=Math.min(radius,.45*Math.min(...size))
    const start=xyz.length/3
    const across=Math.max(size[1-long],d)
    const u=.5+(rng()-.5)*Math.max(0,.92-across*pixels/stockWidth)
    const v=.5+(rng()-.5)*Math.max(0,.95-size[long]*pixels/8192)
    const polarity=rng()>.5?1:-1
    const wood=new T.Color(tint).multiplyScalar(.96+.07*rng())
    const {position:p,normal:n}=block.attributes
    half.fromArray(size).multiplyScalar(.5).subScalar(r)
    for(let i=0;i<p.count;i++){
      corner.fromBufferAttribute(p,i).multiplyScalar(6)
      bevel.copy(corner).clampScalar(-1,1)
      corner.sub(bevel).normalize()
      bevel.multiply(half).addScaledVector(corner,r)
      xyz.push(bevel.x+x,bevel.y+y,bevel.z+z)
      normals.push(corner.x,corner.y,corner.z)
      const face=n.getX(i)?0:n.getY(i)?1:2
      const along=face===long?1-long:long,cross=3-face-along
      uv.push(u+bevel.getComponent(cross)*Math.min(.9/Math.max(across,1),pixels/stockWidth),
        v+bevel.getComponent(along)*polarity*pixels/8192)
      const patina=1+.12*Math.max(0,corner.y)-.16*Math.max(0,-corner.y)
      colors.push(wood.r*patina,wood.g*patina,wood.b*patina)
    }
    for(const index of block.index.array)tri.push(start+index)
  }
  function finish(){
    const g=new T.BufferGeometry()
    for(const [key,values] of Object.entries({position:xyz,normal:normals,color:colors,uv}))
      g.setAttribute(key,new T.Float32BufferAttribute(values,key==='uv'?2:3))
    g.setIndex(tri)
    a.piece(parent,g,'hearthOak',0xffffff,0,0,0,1,1,1)
  }
  return {rail,finish}
}

// Face frames, recessed wainscot panels and a routed apron under the stool.
export function panelling(rail,x,low,width){
  for(let i=0;i<3;i++){
    const u=x+(i-1)*39.4
    for(const side of [-1,1])
      rail(u+side*8.65,31,2.81,17.3,39,1.45,0x805139,.61,true)
    for(const sign of [-1,1]){
      rail(u+sign*16.7,31,3.85,1.9,38,1.9,0xaf7950,.58)
      rail(u,31+sign*18.3,3.96,32,1.8,1.9,0x9e6840,.62)
    }
    rail(u-19.7,31,3.48,4.6,42,3.5,0x63371e)
  }
  for(const [y,h,d,c] of [[6,11,9,0x5d361f],[12,2.4,10,0x9a6943],[51,5,8,0x61381e],[54,2,11,0xa06f4b]])
    rail(x,y,d/2,width+21,h,d,c,.65)
  for(const [dy,h,d,w,c] of [[-9,5,13,150,0x724125],[-6,2.3,18,153,0xba8252],[-4,2.4,24,158,0x5b301d],
    [-1.55,3.9,31,164,0x9d6942],[0,1.2,31.3,165,0xbb8655]])
    rail(x,low+dy,d/2-1,w-38,h,d,c,.61)
  for(const side of [-1,1]){
    const u=x+side*46
    rail(u,low-13,6.8,7.8,9.2,11,0x875032)
    rail(u,low-9,12.1,8.8,4.7,18,0x936140)
  }
}
