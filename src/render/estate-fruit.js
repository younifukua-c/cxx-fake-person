import * as T from '/three/three.module.js'
import {noise,paint} from './garden-craft.js'

const {sin,cos,PI}=Math
export function appleForm(){
  const geo=new T.SphereGeometry(1,16,10)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
    const r=(1+.17*y)*(1+.062*cos(5*Math.atan2(x,z)))
    p.setXYZ(i,x*r,y*(.96-.32*Math.abs(y)**12),z*r)
  }
  geo.computeVertexNormals()
  return geo
}

const fruitSkins=new Map()
let peel
export function fruitSkin(color=0xffffff){
  if(fruitSkins.has(color))return fruitSkins.get(color)
  peel??=paint(128,(ctx,n)=>{
    const fleck=noise(1409)
    const pixels=ctx.createImageData(n,n)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const angle=x*2*PI/n
      const sun=cos(angle)*sin(y*PI/n)
      const blush=.5+.42*sun+.08*sin(19*angle+cos(3*y/n))
      const spot=fleck()>.982?63:0
      const value=198+blush*47+fleck()*12
      pixels.data.set([value+spot,value-79*blush+spot,value-64*blush+spot,255],4*(y*n+x))
    }
    ctx.putImageData(pixels,0,0)
  })
  const mat=new T.MeshStandardMaterial({color,map:peel,bumpMap:peel,bumpScale:.02,roughness:.48})
  fruitSkins.set(color,mat)
  return mat
}
