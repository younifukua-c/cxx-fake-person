// Offline only. Keep the scan's exact indices, UVs and embedded JPEGs. Sample
// the existing flock rig in metres so Interchange can build native clips.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {registerHooks} from 'node:module'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {flock,kernels,poultryPose} from '../src/core/livestock.js'
import {firstSip,waterPose} from '../src/core/pen-sips.js'

const hook=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {poultry,poultryGeometry}=await import('../src/render/poultry.js')
hook.deregister()
const output=process.argv[2]
const standard=JSON.parse(await readFile(new URL('../Unreal/Content/Python/daily_standard.json',import.meta.url)))
const data=await readFile(new URL('../public/art/estate/farm-hen.glb',import.meta.url))
assert.equal(createHash('sha256').update(data).digest('hex'),'8833425fdcee6b34ff40c6bd8cd27801f1009a491bd4fc0b58b7894272dc80e0')
const end=20+data.readUInt32LE(12),doc=JSON.parse(data.subarray(20,end))
const loader=new GLTFLoader()
loader.register(()=>({name:'geometry-only',loadMaterial:()=>Promise.resolve(new T.MeshStandardMaterial())}))
const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
scene.updateMatrixWorld(true)
const source=scene.getObjectByProperty('isMesh',true),bird=flock[0]
const geometry=poultryGeometry(source),pen=new T.Group()
const animate=poultry(pen,bird,geometry,source.material)
const model=pen.children[0],bones=model.skeleton.bones
const height=bird.h*standard.camera.unitCm/100
const body=Buffer.from(data.subarray(end+8)),chunks=[body]
const attributes=doc.meshes[0].primitives[0].attributes
const position=doc.accessors[attributes.POSITION],view=doc.bufferViews[position.bufferView]
const points=new Float32Array(body.buffer,body.byteOffset+view.byteOffset,position.count*3)
const bounds=new T.Box3(),point=new T.Vector3()
for(let i=0;i<position.count;i++){
  point.fromBufferAttribute(geometry.attributes.position,i).multiplyScalar(height).toArray(points,i*3)
  bounds.expandByPoint(point)
}
assert(Math.abs(bounds.min.y)<1e-6&&Math.abs(bounds.max.y-height)<1e-6)
position.min=bounds.min.toArray()
position.max=bounds.max.toArray()
doc.nodes[0].name=doc.meshes[0].name='FarmHen'
doc.materials[0].name='Feathers'
doc.materials[0].pbrMetallicRoughness.metallicFactor=0
function append(array,type,stride,extra={}){
  const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength)
  const bufferView=doc.bufferViews.length,byteOffset=doc.buffers[0].byteLength
  assert.equal(bytes.length%4,0)
  doc.bufferViews.push({buffer:0,byteOffset,byteLength:bytes.length})
  doc.buffers[0].byteLength+=bytes.length
  chunks.push(bytes)
  return doc.accessors.push({bufferView,componentType:array instanceof Uint16Array?5123:5126,
    type,count:array.length/stride,...extra})-1
}
attributes.JOINTS_0=append(geometry.attributes.skinIndex.array,'VEC4',4)
attributes.WEIGHTS_0=append(geometry.attributes.skinWeight.array,'VEC4',4)
const offset=v=>v.clone().multiplyScalar(height).toArray()
const inverse=new Float32Array(16*bones.length)
bones.forEach((bone,i)=>{
  const children=bone.children.map(child=>bones.indexOf(child)+1)
  doc.nodes.push({name:bone.name.replaceAll(' ',''),translation:offset(bone.position),
    ...(children.length?{children}:{})})
  new T.Matrix4().makeTranslation(...offset(bone.getWorldPosition(new T.Vector3()).negate().divideScalar(bird.h))).toArray(inverse,i*16)
})
doc.nodes[0].skin=0
doc.scenes[0].nodes.push(1)
doc.skins=[{skeleton:1,joints:bones.map((_,i)=>i+1),inverseBindMatrices:append(inverse,'MAT4',16)}]
doc.animations=[]
const contacts={}
function clip(name,frames,sample,contact){
  const times=Float32Array.from({length:frames+1},(_,i)=>i/30)
  const input=append(times,'SCALAR',1,{min:[0],max:[times.at(-1)]})
  const tracks=bones.map(()=>({translation:[],rotation:[]}))
  for(const time of times){
    sample(time)
    bones.forEach((bone,i)=>{
      tracks[i].translation.push(...offset(bone.position))
      tracks[i].rotation.push(...bone.quaternion.toArray())
    })
  }
  const channels=[],samplers=[]
  tracks.forEach((track,i)=>{
    for(const [path,values] of Object.entries(track)){
      const rotation=path==='rotation',stride=rotation?4:3
      if(!values.some((v,j)=>Math.abs(v-values[j%stride])>1e-7))continue
      channels.push({sampler:samplers.length,target:{node:i+1,path}})
      samplers.push({input,output:append(Float32Array.from(values),rotation?'VEC4':'VEC3',stride)})
    }
  })
  assert(channels.length>0)
  doc.animations.push({name,channels,samplers})
  contacts[name]={seconds:frames/30,contact}
}
const air={yard:16,humidity:.65,intensity:0}
const peck=Math.min(...kernels.filter(k=>k.bird===0).map(k=>k.time))-bird.start
clip('Peck',18,t=>animate(t,null,poultryPose(bird,bird.start+t),air),peck)
const visit={penSips:{shares:{[bird.id]:1}}}
clip('Sip',36,t=>{
  visit.penSips.time=firstSip(bird.id)-.65+t
  animate(t,null,waterPose(visit,bird),air)
},.65)
clip('Roost',78,t=>animate(t,null,null,air,undefined,1))
const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc((raw.length+3)&~3,32)
raw.copy(json)
const header=data.subarray(0,20),binary=data.subarray(end,end+8)
header.writeUInt32LE(28+json.length+doc.buffers[0].byteLength,8)
header.writeUInt32LE(json.length,12)
binary.writeUInt32LE(doc.buffers[0].byteLength)
await writeFile(join(output,'FarmHen.glb'),Buffer.concat([header,json,binary,...chunks]))
await writeFile(join(output,'hen.json'),JSON.stringify({heightCm:height*100,contacts}))
