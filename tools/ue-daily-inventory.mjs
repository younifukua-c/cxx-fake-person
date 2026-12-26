// Reconcile source files, UE import receipts and package bytes. The render
// evidence independently reports which of these materials were actually bound.
import {createHash} from 'node:crypto'
import {readFileSync,statSync,closeSync,readSync,openSync} from 'node:fs'
import {basename} from 'node:path'
import assert from 'node:assert/strict'
import {selectFiles,verify} from './ue-daily-sources.mjs'

const project=new URL('../',import.meta.url)
const base='E:/temp/Pineveil/VisualSystem/'
const library='Unreal/Content/Pineveil/Daily/Masters8K/'
const json=path=>JSON.parse(readFileSync(path,'utf8'))
const standard=json(new URL('Unreal/Content/Python/daily_standard.json',project))
const {official}=json(new URL('docs/visual-8k-sources.json',project))
const imports=process.argv.slice(2)
// A second checkout may only have the LFS packages, not the workstation's
// original download cache or import logs. Validate those bytes independently.
if(imports.length===1&&imports[0]==='--verify-packages'){
  const inventory=json(new URL('docs/visual-master-inventory.json',project))
  assert.equal(inventory.standardId,standard.id)
  assert.equal(inventory.library,library)
  let bytes=0,count=0
  function check(name,expected){
    const actual=pkg(name)
    assert.deepEqual(actual,expected,'Package differs from inventory: '+name)
    bytes+=actual.bytes
    count++
  }
  for(const [kind,{scan}] of Object.entries(standard.surfaces)){
    const group=inventory.groups[kind]
    assert.equal(group.scan,scan)
    for(const channel of ['diff','nor_gl','rough']){
      const name=scan+'_'+channel+'_8k'
      const file=group.channels[channel]
      assert.equal(file.name,name+'.jpg')
      check(name,file.package)
    }
  }
  for(const [id,{surface}] of Object.entries(standard.finishes)){
    const name='M_'+surface+'_'+id
    check(name,inventory.finishes[name])
  }
  console.log('Verified',count,'UE packages,',bytes,'bytes against',inventory.standardId)
  process.exit(0)
}
assert.ok(imports.length,'Pass the maps-<id> import receipts')
const textures=new Map(),materials=new Set()
for(const id of imports){
  assert.match(id,/^maps-\d+$/)
  const root=base+'UE/'+id+'/'
  assert.equal(json(root+'exit.json').code,0)
  assert.equal(json(root+'Exports/result.json').ok,true)
  const report=json(root+'Exports/imports.json')
  for(const texture of report.textures){
    assert.ok(!textures.has(texture.path),'Overlapping receipts')
    textures.set(texture.path,{...texture,receipt:id})
  }
  for(const path of report.materials)materials.add(path)
}
function* chunks(file){
  const fd=openSync(file,'r'),buffer=Buffer.allocUnsafe(256*1024)
  try{
    let n
    while((n=readSync(fd,buffer,0,buffer.length,null)))yield buffer.subarray(0,n)
  }finally{closeSync(fd)}
}
function pkg(name){
  assert.match(name,/^[a-z0-9_]+$/i)
  const file=new URL(library+name+'.uasset',project)
  const hash=createHash('sha256')
  for(const bytes of chunks(file))hash.update(bytes)
  const size=statSync(file).size
  assert.ok(size>256,'Check Git LFS checkout for '+name)
  return {bytes:size,sha256:hash.digest('hex')}
}
const pathFor=name=>'/Game/Pineveil/Daily/Masters8K/'+name+'.'+name
function source(file){
  const name=basename(file.url)
  const path=base+'Sources/8k/'+name
  return {name,bytes:file.size,sha256:verify(chunks(path),file)}
}
const groups={}
for(const [kind,{scan}] of Object.entries(standard.surfaces)){
  const channels={}
  for(const file of selectFiles([scan])){
    const original=source(file)
    const name=basename(original.name,'.jpg')
    const t=textures.get(pathFor(name))
    assert.equal(t?.kind,kind)
    assert.equal(t.sha256,original.sha256)
    assert.equal(t.channel,({Diffuse:'diff',nor_gl:'nor_gl',Rough:'rough'})[file.channel])
    channels[t.channel]={...original,receipt:t.receipt,package:pkg(name)}
  }
  assert.equal(Object.keys(channels).length,3)
  groups[kind]={scan,channels}
}
const finishes={}
for(const [id,{surface}] of Object.entries(standard.finishes)){
  const name='M_'+surface+'_'+id
  assert.ok(materials.has(pathFor(name)),name)
  finishes[name]=pkg(name)
}
const [hdr]=selectFiles([official.environment.id])
assert.equal(hdr.channel,'hdr')
const sky={...source(hdr),resolution:[8192,4096],imported:false}
const bytes=[...Object.values(groups)].flatMap(g=>Object.values(g.channels)).reduce((n,t)=>n+t.bytes,0)
assert.equal(bytes,official.daily_7_scans_3map_bytes)
console.log(JSON.stringify({standardId:standard.id,provider:official.provider,license:official.license,
  manifest:'visual-8k-sources.json',library,textureResolution:[8192,8192],bytes,groups,finishes,sky},null,2))
