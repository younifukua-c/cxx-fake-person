import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {renderParameters} from '../tools/ue-daily-profiles.mjs'
import {dailyRoute} from '../tools/ue-daily-route.mjs'
import {missingSurfaces} from '../tools/ue-daily-probes.mjs'
import {fitsNative8K} from '../src/render/lens.js'

const path = name => new URL('../'+name, import.meta.url)
const json = async name => JSON.parse(await readFile(path(name),'utf8'))
const standard = await json('Unreal/Content/Python/daily_standard.json')
const measured = await json('docs/visual-daily-ue.json')
const sources = await json('docs/visual-8k-sources.json')

test('三处 Dusk 光影参考与早期起居室原图分开登记',()=>{
  const ref=standard.lightingReference
  assert.equal(ref.scope,'lighting-materials-only')
  assert.notEqual(ref.run,standard.approved.source.split('/')[0])
  assert.deepEqual(Object.keys(ref.sha256).sort(),['daily.png','porch.png','yard.png'])
  assert.equal(new Set(Object.values(ref.sha256)).size,3)
  for(const id of Object.values(ref.sha256))assert.match(id,/^[a-f0-9]{64}$/)
})

test('三处 Dusk 光影参考仅核本地收据及 PNG 头，不解码或核整图',async t=>{
  const ref=standard.lightingReference, base='E:/temp/Pineveil/VisualSystem/UE/'+ref.run
  let row
  try { row=JSON.parse(await readFile(base+'/measurements.json','utf8')) }
  catch(e){ if(e.code==='ENOENT')return t.skip('未挂载历史测量目录'); throw e }
  assert.equal(row.map,standard.approved.map)
  assert.equal(row.run,ref.run)
  assert.equal(row.preset,ref.preset)
  assert.deepEqual(row.viewport,standard.viewport)
  assert.deepEqual(row.screen,{'r.ScreenPercentage':100,'r.SecondaryScreenPercentage.GameViewport':100,'r.DynamicRes.OperationMode':0})
  for(const [file,digest] of Object.entries(ref.sha256)){
    assert.equal(row.sha256[file],digest)
    const f=await open(base+'/Exports/'+file,'r')
    try {
      const header=Buffer.alloc(24)
      assert.equal((await f.read(header,0,24,0)).bytesRead,24)
      assert.equal(header.subarray(0,16).toString('hex'),'89504e470d0a1a0a0000000d49484452')
      assert.deepEqual([header.readUInt32BE(16),header.readUInt32BE(20)],standard.viewport)
    } finally { await f.close() }
  }
})

test('默认日常按留边后的物理尺寸识别 8K，较小窗口仍用普通画布',()=>{
  const stage={width:7675.765625,height:4319.90625}
  assert.ok(fitsNative8K(stage,1))
  assert.ok(fitsNative8K({width:stage.width/2,height:stage.height/2},2))
  assert.ok(fitsNative8K({width:7680,height:4322},1))
  assert.equal(fitsNative8K(stage,.5),false)
  assert.equal(fitsNative8K({width:7675,height:4319},1),false)
  assert.equal(fitsNative8K({width:3840,height:4320},1),false)
})

test('已确认图保留原始 PNG、原生尺寸与独立来源', async () => {
  const {approved,viewport}=standard
  const image=await readFile(path(approved.attachment))
  assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a','需检出 LFS 原图')
  assert.deepEqual(viewport,[7680,4320])
  assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],viewport)
  assert.equal(createHash('sha256').update(image).digest('hex'),approved.attachmentSha256)
  assert.deepEqual(measured.approvedReference,approved)
  assert.equal(measured.standardId,standard.id)
  assert.notEqual(approved.source.split('/')[0],measured.run)
  assert.notEqual(approved.runtimePngSha256,measured.sha256['daily.png'])
  assert.equal(measured.visualApproval,false)
})

test('独立材质库的七组母版和饰面收据对应官方清单，天空原件另列',async()=>{
  const inventory=await json('docs/visual-master-inventory.json')
  assert.equal(inventory.standardId,standard.id)
  assert.deepEqual(inventory.textureResolution,[8192,8192])
  assert.deepEqual(Object.keys(inventory.groups).sort(),Object.keys(standard.surfaces).sort())
  const channels={diff:'Diffuse',nor_gl:'nor_gl',rough:'Rough'}
  let bytes=0
  for(const [kind,{scan}] of Object.entries(standard.surfaces)){
    const group=inventory.groups[kind]
    assert.equal(group.scan,scan)
    const expected=sources.official.textures.find(t=>t.id===scan).files_8k
    assert.deepEqual(Object.keys(group.channels).sort(),Object.keys(channels).sort())
    for(const [channel,source] of Object.entries(channels)){
      const file=group.channels[channel]
      assert.equal(file.name,expected[source].url.split('/').at(-1))
      assert.equal(file.bytes,expected[source].size)
      assert.match(file.sha256,/^[0-9a-f]{64}$/)
      assert.match(file.receipt,/^maps-\d+$/)
      assert.match(file.package.sha256,/^[0-9a-f]{64}$/)
      bytes+=file.bytes
    }
  }
  assert.equal(bytes,sources.official.daily_7_scans_3map_bytes)
  assert.equal(bytes,inventory.bytes)
  assert.deepEqual(Object.keys(inventory.finishes).sort(),Object.entries(standard.finishes)
    .map(([id,f])=>'M_'+f.surface+'_'+id).sort())
  assert.equal(inventory.sky.bytes,sources.official.environment.files_8k.hdr.size)
  assert.deepEqual(inventory.sky.resolution,[8192,4096])
  assert.equal(inventory.sky.imported,false)
})

test('8K 基准与省显存实测共用像素尺寸，独立记录采样与阴影', () => {
  const {native,quality,laptopOverrides}=standard
  assert.equal(native['r.ScreenPercentage'],100)
  assert.equal(native['r.SecondaryScreenPercentage.GameViewport'],100)
  assert.equal(native['r.DynamicRes.OperationMode'],0)
  assert.equal(native['r.TSR.History.ScreenPercentage'],100)
  assert.equal(native['r.Shadow.Virtual.Enable'],1)
  assert.equal(quality['r.AntiAliasingMethod'],4)
  assert.equal(quality['r.DynamicGlobalIlluminationMethod'],1)
  assert.equal(quality['r.ReflectionMethod'],1)
  assert.equal(quality['r.Shadow.Virtual.MaxPhysicalPages'],4096)
  assert.ok(Object.keys(native).every(k=>!(k in quality)&&!(k in laptopOverrides)))
  assert.equal(measured.preset,'laptop')
  assert.deepEqual(measured.profile,laptopOverrides)
  assert.notEqual(laptopOverrides['r.AntiAliasingMethod'],quality['r.AntiAliasingMethod'])
  assert.deepEqual(measured.viewport,standard.viewport)
  for(const [key,value] of Object.entries(measured.screen))assert.equal(native[key],value)
})

test('阴影测试只恢复基准页数，历史缓存测试只修改 TSR 历史，不影响原参数',()=>{
  const reference=renderParameters(standard,'reference')
  const laptop=renderParameters(standard,'laptop')
  const key='r.Shadow.Virtual.MaxPhysicalPages'
  assert.equal(laptop[key],1024)
  assert.deepEqual(renderParameters(standard,'shadows'),{...laptop,[key]:4096})
  assert.deepEqual(renderParameters(standard,'resident'),{...laptop,[key]:4096,'r.TextureStreaming':0})
  assert.deepEqual(renderParameters(standard,'history'),{...reference,'r.TSR.Resurrection':0})
  assert.deepEqual(renderParameters(standard,'reference'),{...standard.native,...standard.quality})
  assert.throws(()=>renderParameters(standard,'constructor'),/Unknown daily profile/)
})

test('七组扫描实机同时核验首屏、全尺寸驻留和同一角色往返，独立于已确认原图',async()=>{
  const sample=await json('docs/visual-daily-followup.json')
  const {preload,route,follow,crossings,walking,movement,grip}=sample
  assert.equal(sample.standardId,standard.id)
  assert.deepEqual(sample.approvedReference,standard.approved)
  assert.equal(sample.visualApproval,false)
  assert.equal(sample.preset,'resident')
  assert.deepEqual(sample.viewport,standard.viewport)
  assert.deepEqual(sample.profile,renderParameters(standard,'resident'))
  assert.deepEqual([...sample.masters].sort(),Object.keys(standard.surfaces).sort())
  assert.equal(preload.lateBuilds,0)
  for(const key of ['startup','daily']){
    assert.match(sample.sha256[key+'.png'],/^[0-9a-f]{64}$/)
    assert.deepEqual(missingSurfaces(preload.approved,preload[key]),[])
  }
  assert.deepEqual(Object.keys(preload.residency),['daily','wide','well','gate'])
  for(const view of Object.values(preload.residency)){
    assert.equal(Object.keys(view).length,21)
    for(const {scan} of Object.values(standard.surfaces)){
      for(const channel of ['diff','nor_gl','rough']){
        const texture=view[scan+'_'+channel+'_8k']
        assert.deepEqual(texture.max,[8192,8192])
        assert.deepEqual(texture.current,texture.max)
        assert.equal(texture.streaming,false)
      }
    }
  }
  assert.deepEqual(follow.map(p=>p.name),dailyRoute.map(([name])=>name))
  assert.ok(follow.every(p=>p.scale===standard.camera.daily.scale))
  assert.deepEqual(crossings.map(c=>c.zone),['yard','hall'])
  assert.deepEqual(Object.keys(movement),follow.map(p=>p.name))
  assert.equal(walking.n,Object.values(movement).reduce((total,s)=>total+s.n,0))
  const first=route[0],home=route.at(-2),restored=route.at(-1)
  assert.ok(route.every(s=>s.actor===first.actor&&s.id===first.id))
  assert.ok(grip.samples>0&&Number.isFinite(grip.maxWristDriftInCupCm))
  assert.ok(route.some(s=>s.place==='hand'&&s.ml===first.ml))
  assert.ok(route.some(s=>s.place==='hand'&&s.ml===0))
  assert.deepEqual([home.zone,home.place,home.ml],['hall','table',0])
  assert.ok(home.water>first.water)
  for(const key of ['x','y','zone','place','ml','water'])assert.equal(restored[key],first[key])
})

test('日常镜头与原正篇构图一致，四组实测共十六个地标', async () => {
  const {camera,lighting}=standard
  const {captures}=await json('docs/visual-baseline-e9fe625.json')
  for(const key of ['x','y','scale']){
    for(const shot of [captures.daily,measured.web.shots.daily]){
      assert.ok(Math.abs(camera.daily[key]-shot.frame[key])<1e-6,key)
    }
  }
  assert.equal(camera.projection,'orthographic')
  assert.equal(camera.unitCm,0.8)
  assert.equal(camera.landmarkTolerancePx,3)
  for(const view of ['daily','hearth','porch','wide']){
    const {errorPx}=measured.camera[view]
    assert.equal(errorPx.length,4)
    assert.ok(errorPx.every(n=>n>=0&&n<=camera.landmarkTolerancePx))
    assert.deepEqual(measured.web.shots[view].drawingBuffer,standard.viewport)
  }
  assert.equal(measured.light.keyLux,lighting.keyLux)
  assert.ok(measured.light.environment.includes(lighting.sky))
  assert.equal(measured.light.shadowedFixtures,17)
})

test('七组材质的来源、物理尺度与二十二种实测饰面一致', () => {
  const {surfaces,finishes}=standard
  const {textures,environment}=sources.official
  assert.equal(textures.length,7)
  assert.equal(environment.id,standard.lighting.sky)
  assert.equal(sources.verifiedAfterCapture.inApprovedFrame,false)
  assert.deepEqual(new Set(textures.map(t=>t.id)),new Set(Object.values(surfaces).map(s=>s.scan)))
  for(const texture of textures){
    assert.ok(texture.size_mm.every(v=>v>0))
    assert.deepEqual(texture.resolution_8k,[8192,8192])
    for(const key of ['Diffuse','nor_gl','Rough']){
      const file=texture.files_8k[key]
      assert.ok(file.size>0)
      assert.match(file.md5,/^[0-9a-f]{32}$/)
      assert.ok(file.url.startsWith('https://dl.polyhaven.org/'))
    }
  }
  const slots=measured.materialBindings.materialIds
  assert.equal(Object.keys(finishes).length,22)
  for(const [id,{surface,roughness,linearTint}] of Object.entries(finishes)){
    assert.equal(surfaces[surface].scan,slots['PineFinish'+id])
    assert.ok(surfaces[surface].projectionCm>0)
    assert.ok(roughness[0]>=0&&roughness[0]<roughness[1]&&roughness[1]<=1)
    assert.ok(linearTint.length===3&&linearTint.every(v=>Number.isFinite(v)&&v>=0))
  }
})
