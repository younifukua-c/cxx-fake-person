import * as T from '/three/three.module.js'
import {noise} from './garden-craft.js'
import {meshBuffer} from './mesh-buffer.js'

const source='/art/estate/'
const textures=new Map()
// UV repeat belongs to the material. Keep one GPU source for all repeats
// and decode scans off the render thread with the same upright orientation.
const originals=new Map()
let bitmaps=false
// Only the interactive renderer opts into upright bitmaps. The offline glTF
// exporter and the standalone viewer read the original image via drawImage.
export function prepareScans(){
  if(bitmaps||typeof createImageBitmap!=='function')return
  bitmaps=true
  for(const atlas of ['woodland','orchard']){
    for(const id of ['diff','nor_gl'])scan(source+atlas+'-leaf-'+id+'.webp')
  }
  // Start the largest, always present sets while the cast loads. The same
  // objects will be claimed by the furniture, walls, fruit trees and woods.
  for(const key of ['hearthrock','saddle','casement','veneer','limewash','white-pine','orchard-bark-brown','orchard-bark-sakura']){
    for(const id of ['diff','nor_gl','rough'])scan(source+key+'-'+id+'.webp')
  }
}
export function scan(file,previewSide){
  if(originals.has(file))return originals.get(file).clone()
  let texture
  if(bitmaps){
    texture=new T.Texture()
    const assign=image=>{
      texture.image=image
      texture.needsUpdate=true
    }
    const options={imageOrientation:'flipY'}
    if(previewSide)Object.assign(options,{resizeWidth:previewSide,resizeHeight:previewSide,resizeQuality:'high'})
    new T.ImageBitmapLoader().setOptions(options).load(file,assign,undefined,()=>{
      new T.ImageLoader().load(file,assign)
    })
  }else texture=new T.TextureLoader().load(file)
  texture.name=file
  originals.set(file,texture)
  return texture
}
export function surface(key,{tint=0xffffff,normal=1,rough=.8,prop=false,repeat=1,leaves=false}={}){
  function sample(id){
    const file=source+key+'-'+id+'.webp',slot=file+'@'+repeat
    if(textures.has(slot))return textures.get(slot)
    const tex=scan(file)
    if(id==='diff')tex.colorSpace=T.SRGBColorSpace
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.repeat.setScalar(repeat)
    tex.anisotropy=8
    textures.set(slot,tex)
    return tex
  }
  const finish=sample(prop?'arm':'rough')
  return new T.MeshStandardMaterial({
    color:tint,map:sample('diff'),normalMap:sample('nor_gl'),roughnessMap:finish,
    normalScale:new T.Vector2(normal,normal),roughness:rough,aoMap:prop?finish:null,
    metalnessMap:prop?finish:null,metalness:prop?1:0,side:leaves?T.DoubleSide:T.FrontSide
  })
}

// Keep the original stains and paint colours in linear space. The scales
// compensate for the average albedo of each scan, including its colour cast.
const finishes={
  stone:['masonry',[3.45,5.05,7.5],.83,1,0],
  slate:['masonry',[3.06,5.24,9.5],.47,.79,0],
  plaster:['lime',[1.74,1.88,2.19],.69,.98,0],
  glaze:['lime',[1.85,2.1,2.54],.09,.31,.02],
  iron:['forged',[10.2,13.6,17.2],.57,.91,.38],
  brass:['forged',[10.7,12.1,13.8],.22,.56,.53],
  paint:['siding',[6.8,10.2,14.6],.68,.96,0],
  bark:['bark',[1.16,1.09,.93],1.18,1,0],
  hide:['hide',[2.15,2.19,2.45],.88,.89,0],
  joinery:['siding',[5.18,7.55,9.66],.54,.86,0]
}
export function finishSurface(kind,color=0xffffff){
  const [key,gain,normal,rough,metal]=finishes[kind]
  const mat=surface(key,{tint:color,normal,rough})
  mat.color.multiply(new T.Color(...gain))
  mat.metalness=metal
  mat.name=kind
  return mat
}

// Run the grain along the longest side of each board. Neighbouring boards
// take different strips of the scan instead of repeating a single knot.
export function timberForms(horizontal=false){
  const shapes=[]
  return (w,h,d,index)=>{
    const axis=h>Math.max(w,d)?1:d>w?2:0
    const variant=index%7
    const slot=axis*7+variant
    if(shapes[slot])return shapes[slot]
    const g=new T.BoxGeometry(1,1,1,3,3,3)
    const {position:p,uv,normal:n}=g.attributes
    for(let i=0;i<p.count;i++){
      const at=[p.getX(i),p.getY(i),p.getZ(i)]
      const face=n.getX(i)?0:n.getY(i)?1:2
      const across=face===axis?(axis+1)%3:3-axis-face
      const along=face===axis?(axis+2)%3:axis
      const strip=(variant+.5+at[across]*.91)/7,run=at[along]+.5+variant*.27
      if(horizontal)uv.setXY(i,run,strip)
      else uv.setXY(i,strip,run)
      // Three sections across each face give a narrow eased edge. Keep
      // the amount smaller on the long axis so the end grain stays square.
      const edge=at.map((value,k)=>Math.sign(value)*(.5-(k===axis?.003:.052)))
      const direction=at.map(v=>Math.abs(v)>.4?Math.sign(v):0)
      const norm=Math.hypot(...direction)
      const rounded=edge.map((v,k)=>v+direction[k]*(k===axis?.003:.052)/norm)
      p.setXYZ(i,...rounded)
      const normal=direction.map((v,k)=>v*(k===axis?12:1))
      const magnitude=Math.hypot(...normal)
      n.setXYZ(i,...normal.map(v=>v/magnitude))
    }
    shapes[slot]=g
    return g
  }
}

// Rolled clay courses. Each overlaps the one below, with a real scalloped
// edge, a dark underside, and a continuous normal map over the slope.
export function roofSlope(a,parent,width,length,rows){
  const count=Math.round(width/12),steps=count*8
  const rng=noise(Math.round(width*length))
  const xyz=[],uv=[],tris=[]
  for(let row=0;row<rows;row++){
    const start=xyz.length/3
    const wear=Array.from({length:count+1},()=>rng()*.93)
    for(let j=0;j<=steps;j++){
      const x=width*(j/steps-.5)
      const u=j/8
      const crest=Math.pow(.5+.5*Math.cos(u*Math.PI*2),2.3)
      for(const t of [0,.96,1,1.001]){
        const lift=t>1?-2.6:0
        const y=2.6*crest+1.6*t+wear[Math.floor(u)]*.58+lift
        xyz.push(x,y,(row+t)*length/rows+t*wear[Math.floor(u)])
        uv.push(u/22,1-(row+t)/12)
      }
      if(!j)continue
      for(let s=0;s<3;s++){
        const i=start+(j-1)*4+s
        tris.push(i,i+1,i+4,i+4,i+1,i+5)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(tris);g.computeVertexNormals()
  const roof=new T.Mesh(g,a.surfaces.tiles)
  roof.castShadow=roof.receiveShadow=true
  parent.add(roof)
  a.beam(parent,'wood',0x795039,0,-2,length*.5,width,3,length)
}

function meshData(part){
  const g=new T.BufferGeometry()
  function read(field,format,size){
    return new T.BufferAttribute(meshBuffer(part[field],format),size)
  }
  for(const field of ['position','uv','normal'])g.setAttribute(field,read(field,Float32Array,field==='uv'?2:3))
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
  g.setIndex(read('indices',Uint16Array,1))
  if(part.rotation)g.applyQuaternion(new T.Quaternion().fromArray(part.rotation))
  return g
}

// FileLoader coalesces concurrent requests for the same scan. The shore,
// driveway and trail use instance transforms, so share the geometry too.
const scans=new WeakMap()
export function loadSet(key,attach){
  new T.FileLoader().setResponseType('json').load(source+key+'.json',parts=>{
    if(!scans.has(parts))scans.set(parts,parts.map(meshData))
    attach(scans.get(parts))
  })
}
