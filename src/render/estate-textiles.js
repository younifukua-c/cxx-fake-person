import * as T from '/three/three.module.js'
import {ground} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {scan,surface} from './estate-surfaces.js'

// Photographed reed ends supply the cut-fibre relief. The projecting
// stems, knots and bindings still use the geometry of the individual prop.
export function straw(){
  const mat=surface('thatch',{normal:.78,rough:.95,leaves:true})
  mat.color.setRGB(2.48,2.38,2.19)
  return mat
}

// The dyed fabric shares a neutral scan. Curved curtains and small props
// inherit the same warp direction, surface normals and roughness.
export function linen(){
  const mat=surface('flax',{normal:.65,rough:.96,repeat:5,leaves:true})
  mat.color.setRGB(1.94,1.87,1.78)
  return mat
}

// CMA 1961.383. One warp runs along the long edge. Only the microstructure
// tiles, so the central tree, animals and woven border each appear once.
export function rug(a){
  const p=ground(a.scene,650,595),rand=noise(919)
  p.name='Woven rug'
  p.rotation.y=.43
  const length=508,width=length*8800/10904
  a.beam(p,'linen',0x744632,0,.54,0,width,1.08,length)
  const geometry=new T.PlaneGeometry(width,length,48,60).rotateX(-Math.PI/2)
  const pos=geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    const edge=Math.min(width/2-Math.abs(x),length/2-Math.abs(z))<12
    pos.setY(i,1.28+(edge?.27:.07)*(1+Math.sin(x*.21+z*.15)))
  }
  geometry.computeVertexNormals()
  const mat=linen()
  mat.name='Woven rug'
  mat.map=scan('/art/estate/detail/rug-diff.webp',2048)
  mat.map.colorSpace=T.SRGBColorSpace
  mat.map.anisotropy=8
  mat.color.setRGB(1,1,1)
  mat.normalScale.setScalar(.43)
  const pile=new T.Mesh(geometry,mat)
  pile.receiveShadow=true
  p.add(pile)
  const threads=Math.floor(width/4)-2
  for(const sign of [-1,1])for(let i=-threads;i<=threads;i++){
    a.rod(p,'linen',i%3?0xd4b284:0xb99367,[i*2,.66,sign*(length/2-1)],
      [i*2+rand()*2,.42,sign*(length/2+3+4*rand())],.95)
  }
}
