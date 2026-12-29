// Authoring only. Read existing household masters in local space, never a screenshot.
import {registerHooks} from 'node:module'
import {writeFileSync} from 'node:fs'
import * as T from 'three'
import {equipment} from './n01-equipment.mjs'

const yard=process.argv[3]==='--yard-parts'
const links={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js',
  '/three/loaders/GLTFLoader.js':'three/addons/loaders/GLTFLoader.js'}
const hooks=registerHooks({resolve:(id,ctx,next)=>next(links[id]??id,ctx)})
const {estateCraft}=await import('../src/render/estate-craft.js')
const {kitchenAndBath}=yard?{}:await import('../src/render/estate-kitchen.js')
const {wardrobe}=yard?{}:await import('../src/render/bedroom-furniture.js')
const {yardParts}=yard?await import('./n01-yard-parts.mjs'):{}
hooks.deregister()
const canvas={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
globalThis.document={createElement:()=>({getContext:()=>canvas})}
T.TextureLoader.prototype.load=()=>new T.Texture()
const scene=new T.Scene(),craft=estateCraft(scene)

const stock={}
function save(name,root,scale=1,source){
  root.removeFromParent()
  root.position.setScalar(0)
  root.rotation.set(0,0,0)
  root.updateMatrixWorld(true)
  const parts={},box=new T.Box3()
  const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.material?.transparent||mesh.isSprite)return
    const geo=mesh.geometry
    const {position,normal,uv}=geo.attributes
    const tint=new T.Color()
    const finish=Object.keys(craft.surfaces).find(k=>craft.surfaces[k]===mesh.material)
    for(let copy=0;copy<(mesh.isInstancedMesh?mesh.count:1);copy++){
      const matrix=new T.Matrix4()
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(copy,matrix)
        mesh.getColorAt(copy,tint)
      }
      matrix.premultiply(mesh.matrixWorld)
      const n=new T.Matrix3().getNormalMatrix(matrix)
      if(source&&(!finish||!mesh.instanceColor))throw Error('Unregistered stock finish '+name)
      const slot=source?finish:mesh.userData.slot??surface(finish,tint)
      const data=parts[slot]??={vertices:[],normals:[],uv0:[],triangles:[]}
      const first=data.vertices.length
      if(source)(data.instances??=[]).push({first,count:position.count,linearTint:tint.toArray()})
      for(let i=0;i<position.count;i++){
        v.fromBufferAttribute(position,i).applyMatrix4(matrix).multiplyScalar(scale)
        box.expandByPoint(v)
        data.vertices.push([v.x,v.z,v.y])
        v.fromBufferAttribute(normal,i).applyMatrix3(n).normalize()
        data.normals.push([v.x,v.z,v.y])
        data.uv0.push([uv.getX(i),1-uv.getY(i)])
      }
      for(let i=0;i<(geo.index?.count??position.count);i+=3){
        const tri=[0,1,2].map(k=>first+(geo.index?.getX(i+k)??i+k))
        a.fromArray(data.vertices[tri[0]])
        b.fromArray(data.vertices[tri[1]])
        c.fromArray(data.vertices[tri[2]])
        if(b.sub(a).cross(c.sub(a)).lengthSq()>1e-10)data.triangles.push(tri)
      }
    }
  })
  const center=box.getCenter(v)
  if(source)source.baseCm=[center.x,center.z,box.min.y]
  for(const batch of Object.values(parts))for(const p of batch.vertices){
    p[0]-=center.x;p[1]-=center.z;p[2]-=box.min.y
  }
  const {x,y,z}=box.getSize(v),size=[x,z,y]
  if(!size.every(n=>n>0))throw Error(name)
  stock[name]={size,parts,source}
  console.log(name,size.map(n=>+n.toFixed(3)),Object.values(parts).reduce((s,b)=>s+b.triangles.length,0),Object.keys(parts).join('/'))
}
function surface(f,t){
  if(f==='wood')return t.r<.42?302:11
  if(f==='brushed'||f==='brass')return 247
  if(f==='nickel')return 252
  if(f==='blackiron')return 259
  if(t.b>t.r*1.2)return 249
  if(t.g>t.r*1.15)return 255
  if(t.r<.185)return 71
  if(t.r>t.g*3)return 250
  return t.r>.69?246:245
}
if(yard){
  yardParts(craft,save)
}else{
  craft.surfaces.linen=craft.surfaces.matte.clone()
  kitchenAndBath(craft)
  wardrobe(craft,scene,'North',0)
  craft.flush()
  for(const [key,path] of [['Wardrobe','North wardrobe'],['Bath','Bathtub']]){
    const root=scene.getObjectByName(path)
    root.getObjectByName('Bath water')?.removeFromParent()
    save(key,root,.8)
  }
  equipment(save)
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(stock,(_,n)=>typeof n==='number'?+n.toFixed(6):n))
