// Pair the raw game viewports. No image adjustments or frame rescaling on disk.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {missingSurfaces,runtimeDevice,sampleSurfaces,textureSnapshots} from './ue-daily-probes.mjs'
import {profileNames,renderParameters} from './ue-daily-profiles.mjs'

const run=process.argv[2]
assert.match(run??'',/^check-\d+$/)
const webRun=process.argv[3]??'web-reference-8k-a'
assert.match(webRun,/^[a-z0-9][a-z0-9_-]{0,47}$/i)
async function json(file){return JSON.parse(await readFile(file,'utf8'))}
const web='E:/temp/Pineveil/VisualSystem/'+webRun+'/'
const baseline=await json(web+'reference.json')
assert.equal(baseline.ok,true)
assert.deepEqual(baseline.source,baseline.after)
const out='E:/temp/Pineveil/VisualSystem/UE/'+run+'/'
const dir=out+'Exports/'
const result=await json(dir+'result.json')
const standard=await json(new URL('../Unreal/Content/Python/daily_standard.json',import.meta.url))
const reference=new URL('../'+standard.approved.attachment,import.meta.url)
const native=standard.viewport
const {profile,screen,viewport}=result.evidence
assert.deepEqual(viewport,native)
assert.equal(screen['r.ScreenPercentage'],100)
assert.equal(screen['r.SecondaryScreenPercentage.GameViewport'],100)
assert.equal(screen['r.DynamicRes.OperationMode'],0)
const {performance:times,motionPerformance:walks,camera,screenshots,route,liftCm,restErrorCm,inputPx}=result.evidence
assert.ok(result.ok&&result.mode==='check'&&result.lights.environment)
const exit=await json(out+'exit.json')
assert.equal(exit.code,0)
const views={daily:'起居室',wide:'全景',hearth:'壁炉',porch:'门廊'}
assert.deepEqual(Object.keys(camera).sort(),Object.keys(views).sort())
assert.ok(Object.values(camera).every(view=>view.errorPx.length===4))
assert.ok([...Object.keys(views),'approach','drink','rest','yard','hall'].every(name=>screenshots.includes(name)))
const urls={}
const hashes={}
const maxError=Math.max(...Object.values(camera).flatMap(view=>view.errorPx))
assert.ok(maxError<=standard.camera.landmarkTolerancePx)
const webError=Math.max(...Object.values(baseline.shots).flatMap(view=>Object.values(view.landmarkErrorPx)))
assert.ok(webError<=5)
async function verify(file){
  const bytes=await readFile(file)
  assert.equal(bytes.toString('ascii',1,4),'PNG')
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],native)
  return createHash('sha256').update(bytes).digest('hex')
}
assert.equal(await verify(reference),standard.approved.attachmentSha256)
for(const key of Object.keys(views)){
  const name=key+'.png',before=web+name
  const shot=baseline.shots[key]
  assert.deepEqual(shot.drawingBuffer,native)
  assert.deepEqual(shot.viewport,[0,0,...native])
  assert.equal(await verify(before),shot.sha256)
  urls[key]=[before,dir+name].map(p=>pathToFileURL(p).href)
}
for(const name of screenshots){
  assert.match(name,/^[a-z]+$/)
  hashes[name+'.png']=await verify(dir+name+'.png')
}
const frames={}
for(const [view,{intervals,...stats}] of Object.entries(times)){
  assert.equal(intervals.length,stats.n)
  assert.ok(stats.n>=30&&stats.n<=180)
  frames[view]=stats
}
const movement={}
assert.ok(walks.yard&&walks.hall)
const movingIntervals=[]
for(const key of Object.keys(walks)){
  const {intervals,...stats}=walks[key]
  assert.ok(intervals.length>0&&intervals.length===stats.n)
  movement[key]=stats
  movingIntervals.push(...intervals)
}
movingIntervals.sort((a,b)=>a-b)
const n=movingIntervals.length
const walking={n,fps:n*1000/movingIntervals.reduce((sum,t)=>sum+t,0),
  p50:movingIntervals[Math.ceil(.50*n)-1],p95:movingIntervals[Math.ceil(.95*n)-1],worst:movingIntervals.at(-1)}
const held=result.evidence.sockets.filter(s=>s.held)
let grip
if(held[0]?.wristInCupCm){
  const offsets=held.map(s=>s.wristInCupCm)
  assert.ok(offsets.every(v=>v.length===3&&v.every(Number.isFinite)))
  const deviations=offsets.map(v=>Math.hypot(...v.map((cm,i)=>cm-offsets[0][i])))
  grip={samples:offsets.length,maxWristDriftInCupCm:Math.max(...deviations)}
}
const runInfo=await json(out+'run.json')
const preset=runInfo.profile??(run==='check-1798269427997'?'laptop':'unclassified')
if(runInfo.standardId){
  assert.equal(runInfo.standardId,standard.id)
  assert.deepEqual(profile,renderParameters(standard,preset))
}
const presetName=profileNames[preset]??'未标记档'
const {follow,crossings}=result.evidence
if(follow){
  assert.deepEqual(crossings.map(point=>point.zone),['yard','hall'])
  assert.deepEqual(follow.map(p=>p.name),Object.keys(walks))
  assert.ok(follow.every(p=>p.scale===standard.camera.daily.scale))
  for(const name of ['steps','well','gate'])assert.ok(hashes[name+'.png'])
}
const log=await readFile(out+'Logs/game.log','utf8')
const runtime={...runtimeDevice(log),elapsedMs:exit.elapsedMs,
  initialFreeSystemMiB:runInfo.initial,minimumFreeSystemMiB:exit.minimum}
const vsm=[...log.matchAll(/Virtual Shadow Map Page Pool overflow \((\d+) page allocations/g)].map(m=>Number(m[1]))
const warnings={vsmReports:vsm.length,largestReportedPageShortfall:Math.max(0,...vsm),
  nonNaniteQueueReports:(log.match(/Non-Nanite Marking Job Queue overflow/g)??[]).length}
const {actors,slots,assignments}=result.materials
assert.equal(assignments.length,slots)
const masters=runInfo.masters??[]
assert.deepEqual(result.materials.masters??[],masters)
let preload
if(masters.length&&result.materials.preload){
  const marker='Pineveil daily materials ready'
  assert.ok(log.includes(marker),'Missing preload marker')
  assert.ok(hashes['startup.png'],'No startup frame')
  assert.equal(result.materials.preload.asyncTextures,0)
  const lateBuilds=log.slice(log.indexOf(marker)).split('\n').filter(line=>
    line.includes('LogTexture:')&&line.includes('/Daily/Masters8K/')&&line.includes('8192x8192'))
  assert.equal(lateBuilds.length,0,'8K texture build during play')
  const approved=sampleSurfaces(reference)
  const startup=sampleSurfaces(dir+'startup.png')
  const daily=sampleSurfaces(dir+'daily.png')
  preload={...result.materials.preload,lateBuilds:lateBuilds.length,approved,startup,daily}
  assert.deepEqual(missingSurfaces(approved,startup),[],'Check startup.png for uncompiled surfaces')
  assert.deepEqual(missingSurfaces(approved,daily),[],'Check daily.png for uncompiled surfaces')
  if(result.evidence.textureViews){
    const residency=textureSnapshots(log)
    assert.deepEqual(Object.keys(residency),result.evidence.textureViews)
    for(const [name,view] of Object.entries(residency)){
      for(const kind of masters)for(const channel of ['diff','nor_gl','rough']){
        const key=standard.surfaces[kind].scan+'_'+channel+'_8k'
        assert.ok(view[key],name+' missing '+key+' in ListTextures')
        if(preset==='resident'){
          assert.deepEqual(view[key].current,[8192,8192],name+' mip dropped for '+key)
        }
      }
    }
    preload.residency=residency
  }
}
if(preset==='resident')assert.deepEqual(Object.keys(preload.residency),['daily','wide','well','gate'])
for(const binding of assignments){
  const recipe=standard.finishes[binding.source.replace('PineFinish','')]
  assert.equal(binding.scan,standard.surfaces[recipe.surface].scan)
  assert.equal(binding.material.includes('/Masters8K/'),masters.includes(recipe.surface))
}
const materialIds=Object.fromEntries(assignments.map(a=>[a.source,a.scan]))
const record={run,source:dir,map:runInfo.opts[1],motionSha256:runInfo.hash,light:result.lights,materialBindings:{actors,slots,materialIds},gameplay:'single dad, no HUD, isolated household',
  viewport,screen,profile,runtime,warnings,webError,maxError,
  web:{source:web,version:baseline.source,chrome:baseline.chrome,shots:baseline.shots},
  comparison:'Matched projection only. WebGL working tree includes concurrent work. Scene, load, roster and timing sources differ.',
  standardId:standard.id,preset,approvedReference:standard.approved,
  visualApproval:false,sha256:hashes,camera,inputPx,frames,movement,liftCm,restErrorCm,route,follow,crossings,
  masters,preload,walking,grip}
await writeFile(out+'measurements.json',JSON.stringify(record,null,2)+'\n')
urls.reference=[urls.daily[0],reference.href]
urls.candidate=[reference.href,urls.daily[1]]
const labels=Object.entries({reference:'已确认 · 起居室',candidate:'基准与本次',...views,daily:'本次起居室'}).map(([k,v])=>'<button data-key="'+k+'">'+v+'</button>').join('')
const names={...views,chairs:'绕椅',door:'门前',steps:'门廊台阶',well:'井边',gate:'铁门',path:'返程',yard:follow?'回院':'出门',entry:'进屋',hall:'回屋'}
const values=Object.entries({...frames,...movement}).map(([k,t])=>'<span>'+names[k]+'　'+t.fps.toFixed(1)+' FPS　P95 '+t.p95.toFixed(1)+' ms</span>').join('')
const actions=Object.entries({startup:'启动帧',approach:'伸手',drink:'举杯',rest:'放回',steps:'门廊台阶',well:'井边',gate:'铁门',yard:names.yard,hall:'返回'})
  .filter(([k])=>screenshots.includes(k)).map(([k,v])=>'<a href="Exports/'+k+'.png">'+v+'</a>').join('')
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>雾松庄园 · 日常实机对照</title>
<style>
*{box-sizing:border-box}body{background:#101516;color:#ede7d9;font:15px/1.6 system-ui;margin:2vh auto;padding:0 3vw;max-width:1700px}
header,nav,footer{display:flex;gap:14px;align-items:center;flex-wrap:wrap}
header{justify-content:space-between;margin-bottom:1em}h1{font:500 24px Georgia,"SimSun",serif;letter-spacing:.1em}
button,a,b{color:#f1d499;text-decoration:none}button{cursor:pointer;background:none;border:1px solid #6c685d;padding:7px 15px;font:inherit;border-radius:4px}
button[aria-pressed=true],button:hover{background:#f1d499;color:#101516}
main{position:relative;aspect-ratio:16/9;width:min(100%,122.66vh);margin:auto;--split:50%;overflow:hidden}
img,input,#line{position:absolute;inset:0;width:100%;height:100%;margin:0}
#before{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
#line{left:var(--split);border-left:2px solid #fce5b4;pointer-events:none}
#line:after{content:"↔";position:absolute;top:48%;left:-18px;background:#fce5b4;color:black;border-radius:50%;width:34px;line-height:34px;text-align:center}
input{opacity:0;cursor:ew-resize}main:focus-within{outline:1px solid #fce5b4}
footer{justify-content:space-between;margin:1em 0}p{color:#adb9b9;margin:.4em 0}
</style>
<header><h1>雾松庄园　/　日常实机对照</h1><nav>${labels}</nav></header>
<main><img id="after" alt="UE 游戏模式"><img id="before" alt="对照原图">
<div id="line"></div><input aria-label="拖动分界线比较原图" type="range" value="50"></main>
<footer><a id="left" target="_blank">左侧　WebGL 正篇原图 ↗</a>拖动分界线 · 7680 × 4320<a id="right" target="_blank">右侧　UE 5.9 样段原图 ↗</a></footer>
<nav><b>UE 离屏采样 · ${presetName}</b>${values}<a href="measurements.json">测量记录 ↗</a></nav>
<p>起居室 ${frames.daily.n} 帧，全景 ${frames.wide.n} 帧，行走共 ${Object.values(movement).reduce((sum,t)=>sum+t.n,0)} 帧。统计游戏主循环间隔。相对原始机位，WebGL 与 UE 的地标投影最大偏差各为 ${webError.toFixed(2)} 和 ${maxError.toFixed(2)} 像素。</p>
<p>首项展示已确认的起居室原图，仅确认静帧方向。其余画面与帧时来自本次独立测试，UE 只载入父亲，无完整界面。WebGL 为测试专用画布尺寸。资产、天气和角色负载不同。本次使用${masters.length?'独立 8K 材质 '+masters.join('、'):'原样段材质'}。</p>
<p>${vsm.length?'引擎报告阴影缓存不足，部分物体可能缺少阴影。':''}${warnings.nonNaniteQueueReports?'非 Nanite 网格的阴影标记队列出现溢出，可能影响性能。':''}每张原图均可单独打开。切换机位时需加载两张 8K 图片。</p>
<nav>动作原帧　${actions}</nav>
<p>「基准与本次」左侧为已确认的 UE 原图，右侧为本次 UE 测试。两档抗锯齿、阴影和运行条件可能不同。${follow?'井边与铁门仅检查到达和返回。':''}</p>
<script>
const pairs=${JSON.stringify(urls)},buttons=document.querySelectorAll('button')
const byId=id=>document.getElementById(id)
for(const button of buttons)button.onclick=()=>{
  const [a,b]=pairs[button.dataset.key]
  byId('left').href=byId('before').src=a
  byId('right').href=byId('after').src=b
  byId('left').textContent=button.dataset.key==='candidate'?'左侧　已确认的 UE 8K 原图 ↗':'左侧　WebGL 正篇原图 ↗'
  byId('right').textContent=button.dataset.key==='reference'?'右侧　已确认的 UE 8K 原图 ↗':'右侧　UE 5.9 · ${presetName} ↗'
  for(const item of buttons)item.setAttribute('aria-pressed',String(item===button))
}
function openView(){
  const key=location.hash.slice(1)
  const view=Array.from(buttons).find(button=>button.dataset.key===key)
  ;(view??buttons[0]).click()
}
window.addEventListener('hashchange',openView)
openView()
document.querySelector('input').oninput=e=>document.querySelector('main').style.setProperty('--split',e.target.value+'%')
</script></html>`
await writeFile(out+'compare.html',page)
console.log(out,frames,maxError,liftCm,restErrorCm)
