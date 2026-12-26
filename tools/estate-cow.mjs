// Convert the tevy v2 dairy cow to standard glTF for the runtime and UE Interchange.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {deflateSync,crc32} from 'node:zlib'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import assert from 'node:assert/strict'

const [source,output]=process.argv.slice(2)
const input=await readFile(source)
assert.equal(createHash('sha256').update(input).digest('hex'),'d2788dd56c326be88149bc1b08f15365e94c6a91f2f719c4c1bd981c4601f4bf')
const jsonEnd=20+input.readUInt32LE(12)
const gltf=JSON.parse(input.subarray(20,jsonEnd)),bin=input.subarray(jsonEnd+8)
const readBasis=file=>readFile(new URL('../node_modules/three/examples/jsm/libs/basis/basis_transcoder.'+file,import.meta.url))
const init=Function('require','__dirname','module',(await readBasis('js')).toString()+'\nreturn BASIS;')
const basis=await init(createRequire(import.meta.url),'.',{} )({wasmBinary:await readBasis('wasm')})
basis.initializeBasis()
await MeshoptDecoder.ready

function u32(n){
  const b=Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(key,data){
  const payload=Buffer.concat([Buffer.from(key),data])
  return Buffer.concat([u32(data.length),payload,u32(crc32(payload))])
}
function png(data){
  const img=new basis.KTX2File(data)
  assert(img.isValid()&&img.startTranscoding())
  const w=img.getWidth(),h=img.getHeight()
  const rgba=Buffer.alloc(w*h*4)
  assert(img.transcodeImage(rgba,0,0,0,13,0,-1,-1))
  img.close();img.delete()
  const rows=Buffer.alloc((w*4+1)*h)
  for(let y=0;y<h;y++)rgba.copy(rows,y*(w*4+1)+1,y*w*4,(y+1)*w*4)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([u32(w),u32(h),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))])
}
const decoded=gltf.bufferViews.map(view=>{
  const ext=view.extensions?.EXT_meshopt_compression
  if(!ext)return bin.subarray(view.byteOffset,view.byteOffset+view.byteLength)
  const bytes=Buffer.alloc(view.byteLength)
  MeshoptDecoder.decodeGltfBuffer(bytes,ext.count,ext.byteStride,bin.subarray(ext.byteOffset,ext.byteOffset+ext.byteLength),ext.mode,ext.filter)
  return bytes
})
const views=[],blocks=[]
let length=0
function append(bytes){
  const id=views.push({buffer:0,byteLength:bytes.length,byteOffset:length})-1
  blocks.push(bytes,Buffer.alloc((-bytes.length)&3))
  length+=(bytes.length+3)&~3
  return id
}
for(const image of gltf.images){
  image.bufferView=append(png(decoded[image.bufferView]))
  image.mimeType='image/png'
}
for(const t of gltf.textures){
  t.source=t.extensions.KHR_texture_basisu.source
  delete t.extensions
}
for(const a of gltf.accessors){
  const view=gltf.bufferViews[a.bufferView],src=decoded[a.bufferView]
  const size={VEC2:2,VEC3:3,VEC4:4,MAT4:16,SCALAR:1}[a.type]
  const bytes={5120:1,5121:1,5122:2,5123:2,5126:4}[a.componentType]
  const stride=view.byteStride||size*bytes
  const out=Buffer.alloc(a.count*size*(a.normalized?4:bytes))
  const signed=a.componentType===5120||a.componentType===5122
  const max=2**(bytes*8-(signed?1:0))-1
  for(let i=0;i<a.count;i++){
    const offset=(a.byteOffset||0)+i*stride
    if(!a.normalized)src.copy(out,i*size*bytes,offset,offset+size*bytes)
    else for(let j=0;j<size;j++){
      const k=offset+j*bytes
      const value=signed?src.readIntLE(k,bytes):src.readUIntLE(k,bytes)
      out.writeFloatLE(Math.max(-1,value/max),(i*size+j)*4)
    }
  }
  if(a.normalized){
    for(const name of ['min','max'])if(a[name])a[name]=a[name].map(x=>Math.max(-1,x/max))
    a.componentType=5126
  }
  delete a.normalized
  a.byteOffset=0
  a.bufferView=append(out)
}
gltf.bufferViews=views
gltf.buffers=[{byteLength:length}]
delete gltf.extensionsRequired
gltf.extensionsUsed=['KHR_materials_specular']
const doc=Buffer.from(JSON.stringify(gltf))
const json=Buffer.alloc((doc.length+3)&~3,32)
doc.copy(json)
const head=Buffer.from(input.subarray(0,20)),start=Buffer.from(input.subarray(jsonEnd,jsonEnd+8))
head.writeUInt32LE(28+json.length+length,8)
head.writeUInt32LE(json.length,12)
start.writeUInt32LE(length)
await writeFile(output,Buffer.concat([head,json,start,...blocks]))
console.log(output,length,gltf.animations.map(x=>x.name))
