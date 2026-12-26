// Uncooked UE runtime on this development machine. Never launch an editor window
// in automated modes or cook/overwrite the Manor and Walk source packages.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {access,readFile,mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {constants,freemem,setPriority} from 'node:os'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {strideSamples} from './ue-daily-stride.mjs'
import {dailyRoute} from './ue-daily-route.mjs'
import {renderParameters} from './ue-daily-profiles.mjs'

const mode=process.argv[2]
const standard=JSON.parse(await readFile(new URL('../Unreal/Content/Python/daily_standard.json',import.meta.url),'utf8'))
const resolution=standard.viewport
const args=process.argv.slice(3)
const groups=args.filter(arg=>arg.startsWith('--masters='))
assert.ok(groups.length<=1,'Specify --masters once')
const masters=groups.length?groups[0].slice('--masters='.length).split(','):[]
assert.ok(new Set(masters).size===masters.length&&masters.every(k=>Object.hasOwn(standard.surfaces,k)),'Unknown 8K master set')
assert.ok(mode!=='maps'||masters.length,'Choose 8K master sets with --masters=Wood,Roof')
assert.ok(!masters.length||['maps','check','play','prepare'].includes(mode),'Invalid master import mode')
const flags=args.filter(arg=>!groups.includes(arg))
assert.ok(!flags.length||flags.length===1&&flags[0].startsWith('--'),'Expected one daily profile flag')
const profile=flags[0]?.slice(2)??'reference'
const nativeProfile=renderParameters(standard,profile)
const resident=profile==='resident'
if(resident){
  assert.ok(['check','play','prepare'].includes(mode),'Full residency is only for the Dusk study')
  assert.equal(masters.length,Object.keys(standard.surfaces).length,'Full residency requires all seven scans')
}
assert.ok(['probe','surfaces','maps','assemble','sky','check','play','prepare'].includes(mode),'Expected prepare, probe, surfaces, maps, assemble, sky, check or play')
const importing=mode==='surfaces'||mode==='maps'
const assembling=mode==='assemble'||mode==='sky'
const root=fileURLToPath(new URL('../',import.meta.url)).replaceAll('\\','/')
const project=root+'Unreal/Pineveil.uproject'
const map=mode==='probe'?'/Game/Pineveil/Preview/Walk':standard.approved.map
const engine='E:/Epic Games/UE_5.9/Engine'
const exe=engine+'/Binaries/Win64/UnrealEditor'+(mode==='play'?'':'-Cmd')+'.exe'
const base='E:/temp/Pineveil/ManorLight'
const ddc=base+'/Unreal/DDC'
const output='E:/temp/Pineveil/VisualSystem/UE/'+mode+'-'+Date.now()
const entry=root+'Unreal/Content/Python/daily_run.py'
const files=[project,exe,entry,ddc,root+'Unreal/Content/Pineveil/Preview/Walk.umap']
if(mode==='sky')files.push(root+'Unreal/Content/Pineveil/Daily/Dining.umap')
if(mode==='check'||mode==='play')files.push(root+'Unreal/Content/Pineveil/Daily/Dusk.umap',root+'tools/ue-daily-session.mjs')
for(const file of files)await access(file)
for(const name of ['User','Shaders','Temp','Logs','Exports','Profile']){
  assert.equal(resolve(output,name).slice(0,3),'E:\\')
  await mkdir(output+'/'+name,{recursive:true})
}
const env={...process.env,UE_SKIP_UBT_SDK_SETUP:'1',UE_DAILY_MODE:mode,UE_DAILY_ROOT:root,UE_DAILY_NODE:process.execPath,
  UE_DAILY_MASTERS:masters.join(','),
  UE_PINEVEIL_OUTPUT:output+'/Exports',TEMP:output+'/Temp',TMP:output+'/Temp',TMPDIR:output+'/Temp',
  DOTNET_CLI_HOME:output+'/Profile',PYTHONPYCACHEPREFIX:output+'/Temp/Python',PYTHONDONTWRITEBYTECODE:'1',
  'UE-LocalDataCachePath':ddc,uebp_LogFolder:output+'/Logs'}
const log=output+'/Logs/game.log'
const opts=[project,...(importing||assembling?['-run=pythonscript','-script='+entry,
  ...(assembling?['-NullRHI','-NoShaderCompile']:['-AllowCommandletRendering','-RenderOffscreen'])]:
  [map,'-game','-ForceEnablePython','-ExecutePythonScript='+entry,'-windowed',
   '-ResX='+resolution[0],'-ResY='+resolution[1],...(mode==='check'?['-ForceRes']:[]),
   ...(mode==='probe'?['-NullRHI']:mode==='play'?[]:['-RenderOffscreen'])]),
  '-NoP4','-NoSplash','-NoLiveCoding','-NoAutoSave','-NoZenAutoLaunch','-NoPythonPipInstall',
  '-ddc=(Local)','-LocalDataCachePath='+ddc,'-UserDir='+output+'/User/','-ShaderWorkingDir='+output+'/Shaders/',
  '-abslog='+log,'-corelimit=2','-DisablePlugins=MetaHumanCharacter','-AsyncStaticMeshCompilationMaxConcurrency=1','-AsyncSkinnedAssetCompilationMaxConcurrency=1',
  '-AsyncTextureCompilationMaxConcurrency=1','-ini:Engine:[SystemSettings]:r.Nanite=0',
  // A cache miss for a BC5 master previously showed the default material
  // through frame 183. Finish the builds before presenting the new surfaces.
  ...(masters.length&&!importing?['-AsyncTextureCompilation=0']:[]),
  ...(resident?['-NoTextureStreaming','-ini:Engine:[DevOptions.Shaders]:bAllowAsynchronousShaderCompiling=False']:[]),
  ...Object.entries(nativeProfile).map(([name,value])=>'-ini:Engine:[SystemSettings]:'+name+'='+value),
  '-ini:Engine:[DevOptions.Shaders]:PercentageUnusedShaderCompilingThreads=90',
  ...(mode==='play'?[]:['-unattended','-NoSound','-stdout','-FullStdOutLogOutput'])]
const dir=base+'/Preview/Exports/'
const glb=await readFile(dir+'Table.glb')
const hash=createHash('sha256').update(glb).digest('hex')
assert.equal(hash,(await readFile(dir+'Table.verified','utf8')).trim())
assert.ok(hash.startsWith('9106952c0a25'),'The animation no longer matches Walk')
const size=glb.readUInt32LE(12)
const gltf=JSON.parse(glb.toString('utf8',20,size+20))
const anim=gltf.animations[0]
function track(bone,type,components){
  const channel=anim.channels.find(c=>gltf.nodes[c.target.node].name===bone&&c.target.path===type)
  const a=gltf.accessors[anim.samplers[channel.sampler].output]
  const v=gltf.bufferViews[a.bufferView]
  assert.equal(a.componentType,5126)
  assert.equal(a.count,271)
  assert.equal(v.byteStride??components*4,components*4)
  const start=glb.byteOffset+28+size+(a.byteOffset??0)+(v.byteOffset??0)
  return new Float32Array(glb.buffer,start,a.count*components)
}
// Remove authored travel from a sampled pose before applying the rule system's
// position. Bone translation is in metres, the UE actor's scale is 0.88.
const motion=track('Motion','translation',3),body=track('Body','rotation',4)
const samples=Array.from({length:271},(_,i)=>{
  const yaw=90-360/Math.PI*Math.atan2(body[i*4+1],body[i*4+3])
  return [motion[i*3]*88,motion[i*3+2]*88,yaw]
})
await writeFile(output+'/Exports/motion.json',JSON.stringify(samples))
await writeFile(output+'/Exports/stride.json',JSON.stringify(strideSamples(track)))
await writeFile(output+'/Exports/route.json',JSON.stringify(dailyRoute))
const memory=()=>Math.round(freemem()/1048576)
// Last 8K launch at 9187 MiB free stalled under sustained pressure before
// sampling. Keep extra headroom for a complete offscreen traversal.
const required=mode==='probe'||assembling?3200:mode==='surfaces'?4600:mode==='maps'?6200:
  mode==='check'?(profile==='laptop'?10300:11500):8200
if(assembling||importing||mode==='check'){
  const deadline=performance.now()+300000
  let ready=0
  while(ready<3&&performance.now()<deadline){
    ready=memory()>=required?ready+1:0
    if(ready<3)await pause(3000)
  }
  if(ready!==3)throw Error('System did not have '+required+' MiB consistently available for '+mode)
}
const initial=memory()
console.log(mode,output,'available MiB',initial)
await writeFile(output+'/run.json',JSON.stringify({mode,exe,opts,initial,hash,resolution,nativeProfile,standardId:standard.id,profile,masters},null,2))
if(mode==='prepare')process.exit(0)
// Only guard our own process. Leave other sessions, settings and projects alone.
if(initial<required)throw Error('Deferred UE launch: available '+initial+' MiB, safety budget '+required+' MiB')
const child=spawn(exe,opts,{cwd:root,env,windowsHide:mode!=='play',stdio:'ignore'})
if(child.pid&&assembling)setPriority(child.pid,constants.priority.PRIORITY_BELOW_NORMAL)
// Use elapsed time for the watchdog. Host clock corrections must not
// invalidate a running capture or extend its unattended time budget.
const start=performance.now()
let minimum=initial,reason='',lowSamples=0
const guard=setInterval(()=>{
  const available=memory()
  minimum=Math.min(minimum,available)
  // A short drop in free RAM during file mapping is common on the workstation.
  // Stop an unattended run on sustained pressure, not a single cache sample.
  lowSamples=available<512?lowSamples+1:0
  if(lowSamples>=10)reason='sustained system memory pressure'
  if(mode!=='play'&&performance.now()-start>1200000)reason='automated run exceeded 20 minutes'
  if(reason)child.kill()
},1000)
let code
try{[code]=await once(child,'exit')}finally{clearInterval(guard)}
await writeFile(output+'/exit.json',JSON.stringify({code,minimum,reason,elapsedMs:Math.round(performance.now()-start)}))
if(reason)throw Error('Stopped '+mode+': '+reason+', minimum free memory '+minimum+' MiB. See '+log)
assert.equal(code,0,'UE failed, inspect '+log)
const status=JSON.parse(await readFile(output+'/Exports/result.json','utf8'))
assert.equal(status.ok,true,status.error??'See '+log)
if(mode==='maps'){
  const {textures,materials}=status.materials
  const selected=Object.values(standard.finishes).filter(item=>masters.includes(item.surface))
  assert.equal(materials.length,selected.length)
  assert.equal(textures.length,masters.length*3)
  const library='/Game/Pineveil/Daily/Masters8K/'
  for(const asset of [...textures.map(t=>t.path),...materials]){
    assert.ok(asset.startsWith(library))
    const name=asset.slice(library.length).split('.')[0]
    assert.match(name,/^[a-zA-Z0-9_]+$/)
    await access(root+'Unreal/Content/Pineveil/Daily/Masters8K/'+name+'.uasset')
  }
}
if(mode==='check'){
  assert.deepEqual(status.evidence.viewport,resolution)
  for(const name of status.evidence.screenshots){
    assert.match(name,/^[a-z]+$/)
    const png=await readFile(output+'/Exports/'+name+'.png')
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],resolution,name)
  }
}
console.log(mode,'completed',status.mode,output)
