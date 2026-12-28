// Project/asset checks only. The compiled route test is Unreal/Tests/ManorRules.cpp.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,open} from 'node:fs/promises'

const base=new URL('../Unreal/',import.meta.url)
const text=path=>readFile(new URL(path,base),'utf8')
const standard=JSON.parse(await text('Content/Python/daily_standard.json'))

test('首宅储藏区使用原生矮隔断和两张完整的 A3 阅读页',async()=>{
  const furniture='Fitted_Store_partition'
  await packageHeader('Content/Pineveil/Daily/Furniture/'+furniture+'.uasset')
  const build=await text('Source/Pineveil/Pineveil.Build.cs')
  const play=await text('Source/Pineveil/ManorPlan.cpp')
  assert.ok(build.includes('$(ProjectDir)/Plans/Pineveil-01-') && build.includes('StagedFileType.UFS'))
  assert.ok(play.includes('FImageUtils::ImportFileAsTexture2D') && play.includes('Game.CanReadPlan()'))
  const pages=[]
  for(const page of [1,2]){
    const png=await readFile(new URL('Plans/Pineveil-01-'+page+'.png',base))
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[2573,3638])
    assert.equal(png.toString('ascii',png.length-8,png.length-4),'IEND')
    pages.push(png)
  }
  assert.equal(pages[0].equals(pages[1]),false)
})

async function packageHeader(path){
  const file=await open(new URL(path,base))
  try{
    const {buffer}=await file.read(Buffer.alloc(4))
    assert.equal(buffer.readUInt32LE(),0x9e2a83c1,path+' needs the UE file, not an LFS pointer')
  }finally{await file.close()}
}

test('原生 PC 默认地图、Cook 地图和受检 Dusk 资产一致',async()=>{
  const descriptor=JSON.parse(await text('Pineveil.uproject'))
  const engine=await text('Config/DefaultEngine.ini')
  const game=await text('Config/DefaultGame.ini')
  const path=standard.approved.map
  assert.ok(descriptor.Modules.some(m=>m.Name==='Pineveil'&&m.Type==='Runtime'&&m.TargetAllowList.includes('Game')))
  assert.ok(engine.includes('GameDefaultMap='+path))
  assert.ok(game.includes('MapsToCook=(FilePath="'+path+'")'))
  await packageHeader(path.replace('/Game/','Content/')+'.umap')
  const stage=await text('Source/Pineveil/ManorStage.cpp')
  const clip=stage.match(/"(\/Game\/Pineveil\/Preview\/[^"]+)\.Table_Anim"/)?.[1]
  assert.ok(clip)
  await packageHeader(clip.replace('/Game/','Content/')+'.uasset')
  assert.doesNotMatch(game,/DirectoriesToAlwaysCook/)
  assert.equal(descriptor.Plugins.find(p=>p.Name==='AndroidFileServer')?.Enabled,false)
  assert.doesNotMatch(engine,/AndroidFileServer/)
  const pack=await text('../tools/native-pc.ps1')
  assert.match(pack,/-PackageListFile=\$run\/packages\.txt/)
  assert.match(pack,/ManorStage\.cpp/)
  assert.match(pack,/ManorDecor\.cpp/)
  assert.match(pack,/-PineveilRestart/)
  assert.match(pack,/Pineveil_QA_01\.sav/)
})

test('原生材质表、打包目录和采样倍率沿用日常原图规范',async()=>{
  const room=await text('Source/Pineveil/ManorDecor.cpp')
  const module=await text('Source/Pineveil/Pineveil.cpp')
  const pack=await text('../tools/native-pc.ps1')
  const masters='/Game/Pineveil/Daily/Masters8K'
  assert.ok(pack.includes(masters+'/M_$key'))
  assert.ok(pack.includes('$standard.finishes'))
  for(const [key,entry] of Object.entries(standard.finishes)){
    const name=entry.surface+'_'+key
    assert.ok(room.includes('"'+name+'"'),name)
    await packageHeader(masters.replace('/Game/','Content/')+'/M_'+name+'.uasset')
  }
  const vars=Object.fromEntries([...module.matchAll(/\{TEXT\("(r\.[^"]+)"\),(\d+)\}/g)].map(([,key,value])=>[key,+value]))
  assert.deepEqual(vars,{...standard.native,...standard.quality})
})

test('原生运行目标禁带原型运行时，计时用未截短帧间隔，截图限定游戏视口',async()=>{
  const files=await Promise.all(['Pineveil.Build.cs','PineveilPlay.cpp','ManorStage.cpp','ManorRunCheck.cpp']
    .map(file=>text('Source/Pineveil/'+file)))
  const [,controller,stage,check]=files
  assert.doesNotMatch(files.join('\n'),/electron|node_modules|three\.js|https?:\/\/|WebBrowser|PythonScriptPlugin/i)
  assert.match(controller,/Game\.Step\(GetWorld\(\)->GetTime\(\).GetDeltaRealTimeSeconds\(\)/)
  assert.ok(stage.includes('SunAt(Game.Day,Game.Minute)'))
  assert.ok(controller.includes('FScreenshotRequest::RequestScreenshot(true,true)'))
  assert.ok(check.includes('PINEVEIL restored-state='))
  assert.ok(check.includes('PINEVEIL saved-state='))
})

test('家庭规则不反向依赖引擎，场景绑定、加载与双进程验证保留独立入口',async()=>{
  const source=async file=>text('Source/Pineveil/'+file)
  const family=await Promise.all(['ManorSession.h','ManorSession.cpp','ManorFamily.h','ManorFamily.cpp',
    'ManorCheckpoint.cpp','ManorFloor.h','ManorFloor.cpp','ManorFrame.h','ManorRoutine.inl','ManorWash.inl'].map(source))
  for(const code of family)assert.doesNotMatch(code,/CoreMinimal|GameFramework|UWorld|Engine\/|GameplayStatics|InputCore|PineveilPlay/)
  const check=await source('ManorRunCheck.cpp')
  const late=check.match(/Path=TEXT\("(\/Game\/[^".]+)\./)?.[1]
  assert.ok(late)
  await packageHeader(late.replace('/Game/','Content/')+'.uasset')
  assert.ok(check.includes('CheckDeferredRig()') && check.includes('GetDefaultMaterial'))
  const pack=await text('../tools/native-pc.ps1')
  assert.ok(pack.includes('ManorRunCheck.cpp') && pack.includes('PINEVEIL late-rig='))
  const stage=await source('ManorStage.cpp')
  assert.ok(stage.includes('LineTraceComponent') && stage.includes('ProjectPointToNavigation'))
  const pc=await source('PineveilPlay.cpp')
  assert.ok(pc.includes('FApp::HasFocus()') && pc.includes('ApplicationWillDeactivateDelegate'))
  assert.ok(pc.includes('Supported(Destination)') && pc.includes('Supported(Target)'))
})

test('Dusk 卫生间由真实场景支撑与扫掠结果启用，动作与规则共用同一条通路',async()=>{
  const source=async file=>text('Source/Pineveil/'+file)
  const [stage,input,hud,verify,session]=await Promise.all([
    source('ManorStage.cpp'),source('PineveilPlay.cpp'),source('PineveilHUD.cpp'),
    source('ManorRunCheck.cpp'),source('ManorSession.cpp')])
  assert.ok(stage.includes('ActorHasTag(TEXT("Water_closet"))'))
  assert.ok(stage.includes('BindPart(Fixture,Installed.Sanitary)'))
  for(const call of ['const auto Junction=Game.Map.Parts().Junction()', 'Fixture->GetActorBounds','Washroom::Approach','SweepTestByChannel','Supported(Junction+(Stand-Junction)'])
    assert.ok(stage.indexOf(call)>=0 && stage.indexOf(call)<stage.indexOf('Game.Bath.Available=true'))
  assert.ok(input.includes('Game.UseToilet()') && hud.includes('PC->ToiletAt('))
  assert.ok(stage.includes('ActorHasTag(TEXT("Washstand"))') && stage.includes('Basin->GetActorBounds'))
  assert.ok(input.includes('Game.WashHands()') && hud.includes('PC->BasinAt('))
  assert.ok(input.includes('Session::DigestFields') && verify.includes('!Game.Bath.HasBasin'))
  assert.ok(verify.includes('!Game.Bath.Available'))
  assert.ok(session.includes('#include "ManorWash.inl"') && session.includes('#include "ManorRoutine.inl"'))
})

test('住宅实景通行、门槛和餐具台位使用同一组场景约束',async()=>{
  const [stage,bindings,decor,play,hud,contract]=await Promise.all([
    'ManorStage.cpp','ManorPassages.cpp','ManorDecor.cpp','PineveilPlay.cpp','PineveilHUD.cpp','ManorFloor.cpp'
  ].map(file=>text('Source/Pineveil/'+file)))
  assert.ok(stage.includes('BindPassages(Kitchen)') && stage.includes('Manor::Entry::Threshold'))
  assert.ok(bindings.includes('SweepTestByChannel') && bindings.includes('PC->Supported('))
  assert.ok(contract.includes('LeafBlocks(From,To,DoorOpen)') && contract.includes('Map.Trace(Map.Owner,From,To)'))
  assert.ok(decor.includes('SetAbsolute(true,true,true)') && decor.includes('Entry::ApronDepth'))
  assert.ok(decor.includes('Manor::EastChairOffset') && bindings.includes('Top->LineTraceComponent'))
  assert.ok(stage.includes('BindPart(Kitchen,Installed.Counter)') && stage.includes('Game.Map.Mounted=&Installed'))
  assert.ok(play.includes('Game.Put(Game.Map.Parts().BasinEdge())') && stage.includes('Manor::DrainHeight'))
  assert.ok(play.includes('ScreenAt(Game.Map.Parts().BasinEdge(),Manor::DrainHeight'))
  assert.ok(bindings.includes('Game.Map.ArmClear=') && bindings.includes('FCollisionShape::MakeSphere'))
  for(const hit of ['EntryAt','KitchenAt']){
    assert.ok(hud.includes('PC->'+hit+'(') && play.includes('if ('+hit+'(At,Size))'))
  }
})

test('角色状态条仅绑定已模拟的六项体感，沿用源图标和两种语言的增减说明',async()=>{
  const [data,hud,input]=await Promise.all(['ManorMeterData.inl','PineveilHUD.cpp','PineveilPlay.cpp']
    .map(file=>text('Source/Pineveil/'+file)))
  const fields=[...data.matchAll(/&Manor::Needs::(\w+),/g)].map(m=>m[1].toLowerCase())
  assert.deepEqual(fields,['full','water','fatigue','sleepiness','bladder','bowel'])
  for(const locale of ['zh-CN','en-US']){
    const messages=JSON.parse(await text('../src/stories/body-meters-'+locale+'.json'))
    for(const name of fields)for(const suffix of ['','.more','.less'])
      assert.ok(data.includes('TEXT("'+messages['bodyMeter.'+name+suffix]+'")'))
  }
  const shapes=[...data.matchAll(/uint8 (\w+)Icon\[\]=\{([^}]+)\}/g)]
  assert.deepEqual(shapes.map(m=>m[1].toLowerCase()),fields)
  for(const [,name,bytes] of shapes){
    const path=bytes.split(',').filter(x=>x.trim()).map(Number)
    assert.ok(path.length%2===0 && path.length>=6,name)
    assert.deepEqual(path.slice(-2),[255,255])
    for(let i=0;i<path.length;i+=2)
      assert.ok((path[i]<=240&&path[i+1]<=240)||(path[i]===255&&path[i+1]===255),name)
  }
  assert.ok(hud.includes('PC.Game.Home.Player') && hud.includes('if (Hover<0) return;'))
  assert.ok(input.includes('Left && !OverStats') && input.includes('Wheel && Cursor && !OverStats'))
})

test('实走采样从同一支撑脚回环，步距严格递增且根运动连续',async()=>{
  const stride=await text('Source/Pineveil/ManorStride.h')
  const data=[...stride.matchAll(/^\s*\{([\d.,f-]+)\},/gm)].map(([,line])=>line.replaceAll('f','').split(',').map(Number))
  assert.equal(data.length,30)
  assert.equal(data[0][1],6)
  assert.equal(data[8][1],14)
  assert.ok(Math.abs(data.at(-1)[0]-data[8][0]-82.33)<.01)
  for(const [i,row] of data.entries()){
    assert.ok(row.length===5&&row.every(Number.isFinite))
    if(i===0)continue
    const [d,t,x,y]=data[i-1]
    assert.ok(row[0]>d && row[1]>t && Math.hypot(x-row[2],y-row[3])<8)
  }
})

test('首宅餐具与两间卧室的独立资产和 Cook 根一致',async()=>{
  const pack=await text('../tools/native-pc.ps1')
  const expected=new Set(['Crockery_Utility','Crockery_Dresser','Crockery_Bowl',
    'Crockery_Plate','Crockery_Chopsticks',
    'Cleaning_Stand','Cleaning_Broom','Cleaning_Mop',
    'Fitted_Main_bedroom','Fitted_Second_bedroom','Fitted_Store_partition'])
  const roots=pack.split('function Write-CookRoots')[1].split('$code =')[0]
  for(const source of ['ManorStage.cpp','ManorCrockery.cpp','ManorCleaning.cpp']){
    assert.ok(roots.includes('/'+source),source)
    const runtime=await text('Source/Pineveil/'+source)
    for(const [,asset,object] of runtime.matchAll(/"\/Game\/Pineveil\/Daily\/Furniture\/(\w+)\.(\w+)"/g)){
      assert.equal(asset,object)
      await packageHeader('Content/Pineveil/Daily/Furniture/'+asset+'.uasset')
      assert.ok(expected.delete(asset),asset)
    }
  }
  assert.deepEqual([...expected],[])
})
