// Poly Haven Food Apple 01, CC0. Put the /files/food_apple_01 manifest
// and the 8K glTF + dependencies in the E-drive work folder. Prefix verified
// 8K JPGs with master- and the .bin with alt- to isolate partial files. Only the
// offline converter needs meshoptimizer@0.24.0 under converter/node_modules.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const dir=process.argv[2]??'E:/temp/Pineveil/LivingEstate/Pomes'
const require=createRequire(join(dir,'converter/package.json'))
const {MeshoptSimplifier:reducer}=require('meshoptimizer')
await reducer.ready
const manifest=JSON.parse(readFileSync(join(dir,'food_apple_01.json'),'utf8').replace(/^\uFEFF/,''))
const model=manifest.gltf['8k'].gltf
const stock='public/art/estate/pome-apple'
function verified(entry){
  const url=new URL(entry.url)
  assert.equal(url.hostname,'dl.polyhaven.org')
  const name=url.pathname.split('/').pop()
  const path=join(dir,(name.endsWith('.jpg')?'master-':name.endsWith('.bin')?'alt-':'')+name)
  const bytes=readFileSync(path)
  assert.equal(bytes.length,entry.size)
  assert.equal(createHash('md5').update(bytes).digest('hex'),entry.md5)
  return path
}

const spec=JSON.parse(readFileSync(verified(model),'utf8'))
const bin=readFileSync(verified(model.include['food_apple_01.bin']))
function accessor(i,Type){
  const a=spec.accessors[i]
  const {byteOffset=0,byteLength}=spec.bufferViews[a.bufferView]
  assert.equal(a.componentType,Type===Float32Array?5126:5123)
  return new Type(bin.buffer,bin.byteOffset+byteOffset,byteLength/Type.BYTES_PER_ELEMENT)
}
const {attributes,indices}=spec.meshes[0].primitives[0]
const pos=accessor(attributes.POSITION,Float32Array)
const nor=accessor(attributes.NORMAL,Float32Array)
const uv=accessor(attributes.TEXCOORD_0,Float32Array)
const faces=Uint32Array.from(accessor(indices,Uint16Array))
const features=new Float32Array(nor.length+uv.length)
for(let i=0;i<uv.length/2;i++){
  features.set(nor.subarray(i*3,i*3+3),i*5)
  features.set(uv.subarray(i*2,i*2+2),i*5+3)
}
// Keep the scanned normals and the UV islands on the reduced picking mesh.
const [tri,error]=reducer.simplifyWithAttributes(faces,pos,3,features,5,
  [.003,.003,.003,.04,.04],null,3*1240,.018)
const [remap,count]=reducer.compactMesh(tri)
assert.ok(count<65535)
const position=new Float32Array(count*3),normal=new Float32Array(count*3)
const texcoords=new Float32Array(count*2)
const {min,max}=spec.accessors[attributes.POSITION]
const radius=(max[0]-min[0])*.5
for(const [i,j] of remap.entries()){
  if(j>=count)continue
  for(let k=0;k<3;k++){
    position[j*3+k]=(pos[i*3+k]-(max[k]+min[k])*.5)/radius
    normal[j*3+k]=nor[i*3+k]
  }
  texcoords[j*2]=uv[i*2]
  texcoords[j*2+1]=1-uv[i*2+1]
}
const pack=arr=>Buffer.from(arr.buffer).toString('base64')
writeFileSync(stock+'.json',JSON.stringify({
  source:'https://polyhaven.com/a/food_apple_01',license:'CC0-1.0',
  position:pack(position),normal:pack(normal),uv:pack(texcoords),indices:pack(Uint16Array.from(tri))
}))
console.log({count,sourceFaces:faces.length/3,faces:tri.length/3,error})
for(const channel of ['diff','nor_gl','rough']){
  const entry=model.include['textures/food_apple_01_'+channel+'_8k.jpg']
  const path=verified(entry)
  const size=execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height',
    '-of','csv=p=0',path],{windowsHide:true,encoding:'utf8'}).trim()
  assert.equal(size,'8192,8192')
  const edge=channel==='diff'?2048:1024
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','2','-filter_threads','2','-i',path,
    '-vf','scale='+edge+':'+edge+':flags=lanczos','-c:v','libwebp','-quality','97','-frames:v','1',
    '-y',stock+'-'+channel+'.webp'],{windowsHide:true})
  console.log(channel,size,edge)
}
