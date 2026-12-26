import * as T from '/three/three.module.js'
import {mesh} from './sculpt.js'
import {finishSurface} from './estate-surfaces.js'

// A small material library shared by the actor and room passes. Texture noise
// is local to the fabric and never advances a character or campaign sequence.
const surfaces=new Map(),tiles=new Map()
function tile(kind){
  if(tiles.has(kind))return tiles.get(kind)
  const sheet=document.createElement('canvas')
  const n=256
  sheet.width=sheet.height=n
  const ctx=sheet.getContext('2d'),pixels=ctx.createImageData(n,n)
  let state=37851
  const grain=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296-.5)
  const {sin,cos,PI}=Math
  for(let y=0;y<n;y++){
    for(let x=0;x<n;x++){
      const i=(y*n+x)*4,u=x*2*PI/n,v=y*2*PI/n
      let r=1,g=1,b=1,l=225+grain()*41
      if(kind==='plaid'||kind==='linen'){
        l=221+grain()*32-22*(x%3===0)-15*(y%3===0)
        for(const k of [x%64,y%64]){
          if(kind==='plaid'){
            if(k<24||k>55){r*=.39;g*=.71;b*=.89}
            if(k===9||k===10||k===50){r=1;g=1.93;b=1.85}
            if(k>26&&k<32){r*=.33;g*=.45;b*=.5}
          }
        }
        if(kind==='linen'&&[8,9,16,17,18,19,20,235,236,237,238,239,246,247].includes(x)){
          r=.52;g=.19;b=.14
        }
      }else if(kind==='glaze'){
        l=244+grain()*17-(grain()>.492?62:0)+sin(5*u+cos(v*8))*3
      }
      pixels.data.set([r*l,g*l,b*l,255],i)
    }
  }
  ctx.putImageData(pixels,0,0)
  const texture=new T.CanvasTexture(sheet)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.anisotropy=4;texture.colorSpace=T.SRGBColorSpace
  tiles.set(kind,texture)
  return texture
}

const finishes={oak:'joinery',steel:'iron',brass:'brass',stone:'stone',slate:'slate',hide:'hide'}
export function finish(kind,color){
  const key=kind+color
  if(!surfaces.has(key)){
    const mat=finishes[kind]?finishSurface(finishes[kind],color):new T.MeshStandardMaterial({
      color,map:tile(kind),bumpMap:tile(kind),bumpScale:.14,roughness:kind==='glaze'?.23:.88})
    mat.side=T.DoubleSide
    surfaces.set(key,mat)
  }
  return surfaces.get(key)
}

// The large key light casts the directional shadow. A short falloff centred
// on each support supplies the occlusion that a single shadow map misses.
let contactMat
const plane=new T.PlaneGeometry(2,2)
export function contact(root,x,y,z,rx,rz){
  if(!contactMat){
    const n=64,texels=new Uint8Array(n*n*4)
    for(let i=0;i<n*n;i++){
      const r=Math.hypot(i%n-31.5,Math.floor(i/n)-31.5)/32
      texels.set([255,255,255,Math.max(0,1-r*r)**3*160],i*4)
    }
    const map=new T.DataTexture(texels,n,n)
    map.magFilter=T.LinearFilter;map.needsUpdate=true
    contactMat=new T.MeshBasicMaterial({map,color:0x170803,transparent:true,depthWrite:false})
  }
  const patch=mesh(root,plane,contactMat,x,y+.15,z)
  patch.castShadow=patch.receiveShadow=false
  patch.rotation.x=-Math.PI/2;patch.scale.set(rx,rz,1)
}

// Rounded boards with an exact outside dimension. Edge loops follow the
// bevel radius, preserving the broad flat face even on very long planks.
const blocks=new Map()
export function block(root,mat,x,y,z,w,h,d,r=1){
  const wood=mat.name==='joinery',hide=mat.name==='hide'
  const variant=wood||hide?Math.abs(Math.round(x*3+y*7+z*13))%7:0
  const key=[w,h,d,r,wood,hide,variant].join(',')
  if(!blocks.has(key)){
    const geo=new T.BoxGeometry(w,h,d,5,5,5),{position,normal,uv}=geo.attributes
    const radius=Math.min(r,w*.49,h*.49,d*.49)
    const half=new T.Vector3(w/2,h/2,d/2)
    const v=new T.Vector3(),edge=new T.Vector3()
    const axis=h>Math.max(w,d)?1:d>w?2:0
    for(let i=0;i<position.count;i++){
      const face=normal.getX(i)?0:normal.getY(i)?1:2
      v.fromBufferAttribute(position,i)
      for(const k of ['x','y','z']){
        const q=v[k]/half[k]
        v[k]=Math.sign(q)*(half[k]-radius+radius*(Math.abs(q)-.2)/.8)
        edge[k]=Math.sign(q)*(half[k]-radius)
      }
      const dir=v.sub(edge).normalize()
      normal.setXYZ(i,dir.x,dir.y,dir.z)
      edge.addScaledVector(dir,radius)
      position.setXYZ(i,edge.x,edge.y,edge.z)
      if(wood||hide){
        const along=face===axis?(axis+2)%3:axis
        const across=3-face-along
        const run=edge.getComponent(along),cross=edge.getComponent(across)
        if(wood)uv.setXY(i,run/195+variant*.317,(variant+.5+cross*.43/half.getComponent(across))/7)
        else uv.setXY(i,run/84+variant*.293,cross/84+variant*.168)
      }else if(h>w&&h>d)uv.setXY(i,uv.getY(i),uv.getX(i))
    }
    blocks.set(key,geo)
  }
  return mesh(root,blocks.get(key),mat,x,y,z)
}
export function turned(root,mat,x,y,z,profile,n=28){
  return mesh(root,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),n),mat,x,y,z)
}
export function ring(root,mat,x,y,z,r,t){
  const hoop=mesh(root,new T.TorusGeometry(r,t,7,48),mat,x,y,z)
  hoop.rotation.x=Math.PI/2
  return hoop
}

// Cross sections from the rear edge over a support and down the front.
export function drape(root,mat,width,sections,wave){
  const points=[],uv=[],indices=[],steps=36
  for(const [row,[y,z]] of sections.entries()){
    for(let i=0;i<=steps;i++){
      const u=i/steps,v=row/(sections.length-1)
      const w=wave*(Math.sin(u*24+.2*v)+Math.cos(u*44-v)*.35)
      points.push((u-.5)*width,y+w*.46,z+w)
      uv.push(u,1-v)
      const j=points.length/3-1,a=j-steps-1
      if(i&&row)indices.push(a-1,j-1,a,a,j-1,j)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  return mesh(root,g,mat)
}
