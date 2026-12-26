// Re-read the captured frame bytes and the live render list together.
// Geometry submitted to the GPU can still be hidden by the depth buffer.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {sizeOf} from './estate-quality.mjs'
import {depth} from '../src/core/country-space.js'

const [root,...args]=process.argv.slice(2)
const archive=args.includes('--archive')
const shots=args.filter(arg=>arg!=='--archive')
assert.ok(shots.length,'node tools/estate-frame-audit.mjs <capture root> [--archive] <tag/shot> ...')
const frames=[]
const read=path=>JSON.parse(readFileSync(path,'utf8'))
function classify(material){
  const {albedo,normal,roughness}=material
  if(!albedo)return '无基础色图'
  if(albedo.canvas)return '画布'
  if(!albedo.width||!albedo.height)return '无法读尺寸'
  if(albedo.width<8192||albedo.height<8192)return '低于 8K 方图'
  return [normal,roughness].every(map=>map?.width>=8192&&map.height>=8192)?'三通道 8K':'基础色 8K'
}
function verify(folder,shot,period){
  const [tag,id]=shot.split('/')
  assert.match(shot,/^[\w-]+\/[\w-]+$/)
  const run=read(join(folder,tag,'frames.json'))
  assert.deepEqual(run.errors,[],tag)
  const entry=run.frames[id],base=join(folder,tag,id)
  const actual=read(base+'.json'),bytes=readFileSync(base+'.png')
  assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256)
  for(const size of [entry.canvas,entry.size,sizeOf(bytes)])assert.deepEqual(size,[7680,4320],shot)
  assert.deepEqual(entry.viewport,[0,0,7680,4320])
  assert.equal(entry.camera,'OrthographicCamera')
  const lights=actual.lamps.filter(o=>o.intensity>0)
  if(actual.cameraLayers!==undefined&&run.porchSwitch&&['porch','unlit'].includes(id)){
    // Fading pooled lights change order and the fire flickers independently.
    // Match the actual light to the projected fixture instead of counting lamps.
    const on=lights.some(l=>{
      if(l.kind!=='PointLight')return false
      const [x,y,z]=l.at
      const v=z*depth-y*Math.sqrt(1-depth*depth)
      return 'lamp:'+ [x,v,y].map(Math.round).join(':')===run.porchSwitch
    })
    assert.equal(on,entry.conditions.porch,shot+' projected porch lamp')
  }
  const counts={}
  const items=actual.draws.map(material=>{
    const status=classify(material)
    counts[status]=(counts[status]??0)+1
    return {status,...material}
  })
  const shadow=lights.find(o=>o.kind==='DirectionalLight'&&o.shadow)?.map
  console.log(shot,items.length,counts['画布']??0,shadow,entry.high?.join(','))
  frames.push({shot,period,counts,shadow,exposure:actual.exposure,toneMapping:actual.toneMapping,
    lamps:actual.lamps,cameraLayers:actual.cameraLayers,metadata:entry,items})
}
const included=new Set(shots)
for(const shot of included)verify(root,shot,archive?'current':undefined)
// A historical manifest only supplies shot names. Reopen the originals,
// check GL buffers and file hashes, and recompute every material count.
if(archive){
  for(const period of ['prior','parent']){
    const folder=period==='parent'?join(root,'..'):root
    for(const {shot} of read(join(folder,'draw-audit.json'))){
      if(period==='prior'&&included.has(shot))continue
      verify(folder,shot,period)
    }
  }
}
writeFileSync(join(root,archive?'player-audit.json':'draw-audit.json'),JSON.stringify(frames,null,2)+'\n')
