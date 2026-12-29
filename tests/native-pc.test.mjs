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

test('住宅试走模型共用显式来源，主角不复制父亲身体和缩放',async()=>{
  const [stage,survey]=await Promise.all(['ManorStage.cpp','ManorSurvey.cpp'].map(f=>text('Source/Pineveil/'+f)))
  for(const file of [stage,survey]) assert.ok(file.includes('if (!BindTablePreview()) return false;'))
  const all=stage+survey
  assert.equal(all.match(/Table\.Table"/g)?.length,1)
  assert.equal(all.match(/Table_Anim\.Table_Anim"/g)?.length,1)
  assert.doesNotMatch(all,/Son->SetActorScale3D\(Father|SetSkeletalMeshAsset\([^;]*GetSkeletalMeshAsset/)
  assert.ok(stage.includes('Son->GetSkeletalMeshComponent()->DoesSocketExist(TEXT("Hand_R"))'))
  assert.ok(stage.includes('Cup->GetSkeletalMeshComponent()->DoesSocketExist(TEXT("EnamelCup"))'))
})

test('Table 预览在绑定时逐档分离搪瓷杯，沿用源材质且不强制细节级别',async()=>{
  const stage=await text('Source/Pineveil/ManorStage.cpp')
  const source=await text('Content/Python/daily_map.py')
  const [,first,end]=source.match(/CUP_SLOTS = range\((\d+), (\d+)\)/)
  assert.deepEqual([...stage.matchAll(/TEXT\("(DadSurface\d+)"\)/g)].map(m=>m[1]),
    Array.from({length:end-first},(_,i)=>'DadSurface'+(+first+i)))
  assert.match(stage,/for \(int32 Lod=0; Lod<Levels; \+\+Lod\)[^]*CupSlots\[Slot\]==CupOnly[^]*ShowMaterialSection\(Slot,INDEX_NONE,Show,Lod\)/)
  assert.ok(stage.includes('const auto& Materials=Body->GetMaterials()'))
  assert.ok(stage.includes('Mesh->IsMaterialSectionShown(Slot,Lod)!=Show'))
  assert.ok(stage.includes('Cup==Father') && stage.includes('PrepareBody(Cup,Clip,true,CupSlots)'))
  for(const body of ['Son','Father']) assert.ok(stage.includes('PrepareBody('+body+',Clip,false,CupSlots)'))
  assert.doesNotMatch(stage,/SetForcedLOD|ShowMaterialSection\(I,I,/)
})

test('手动性能采样仅限隔离 QA 进程，按段计时且不写画质和模拟状态',async()=>{
  const [play,run,header,rules,automation]=await Promise.all([
    'Source/Pineveil/PineveilPlay.cpp','Source/Pineveil/ManorRunCheck.cpp','Source/Pineveil/ManorFrame.h',
    'Tests/ManorRules.cpp','../tools/native-pc.ps1'
  ].map(text))
  const gate=play.slice(play.indexOf('ManualQA='),play.indexOf('#endif',play.indexOf('ManualQA=')))
  for(const term of ['!FApp::IsUnattended()', '!FParse::Param(FCommandLine::Get(),TEXT("RenderOffscreen"))',
    'PineveilCheck','SaveToUserDir','UserDir=','!UserDirectory.IsEmpty()']) assert.ok(gate.includes(term),term)
  assert.ok(play.indexOf('if (ManualQA) SampleRoute();')>play.indexOf('if (!Foreground ||'))
  assert.ok(play.indexOf('if (ManualQA) SampleRoute();')<play.indexOf('SurveyInput(Elapsed)'))
  const sample=run.slice(run.indexOf('void APineveilController::SampleRoute()'),run.indexOf('void APineveilController::CheckRun('))
  for(const term of ['EKeys::F8','FrameTimes.Num()<Limit','FPlatformTime::Seconds()','ResidentRoute.Summary()',
    'ClickRoute.Summary()','r.ScreenPercentage','r.DynamicRes.OperationMode','TEXT("MANUAL")']) assert.ok(sample.includes(term),term)
  assert.doesNotMatch(sample,/InputKey\(|RequestExit|\.Set\(|->Set\(|\.Step\(|WriteSlot|TEXT\("PASS"\)/)
  assert.ok(automation.includes('PINEVEIL PASS frames=') && run.includes('ReportFrames(FrameTimes,TEXT("PASS"))'))
  assert.ok(header.includes('LowOne=Slow*1000./Tail') && header.includes('P99=Ms[(99LL*Count-1)/100]'))
  assert.ok(rules.includes('Report.LowOne==20') && rules.includes('Report.Over60==2 && Report.Over30==1'))
})

test('N01 门廊上缘命中横梁时按棚组剖切，角色隐私和遮雨仍走物理查询',async()=>{
  const [level,check,view,stage,ground,house,fit]=await Promise.all([
    'Content/Python/n01_level.py','Content/Python/n01_check.py','Source/Pineveil/ManorSurveyActions.cpp',
    'Source/Pineveil/ManorStage.cpp','Source/Pineveil/ManorGround.cpp',
    'Content/Python/homestead_n01.json','Content/Python/n01_interiors.json'
  ].map(text))
  const [x,,u,v]=JSON.parse(house).porch
  const [[routeX,from],[,to]]=JSON.parse(fit).trips[0]
  const [,offset,h,width,height]=level.match(/block\("porchBeam","Joinery",.*?v-(\d+),(\d+)\),\(u-x,(\d+),(\d+)\),302\)/).map(Number)
  const [,depth,rise]=stage.match(/RotateVector\(\{0,([\d.]+),([\d.]+)\}/).map(Number)
  const slice=Number(view.match(/Slice\*(\d+)/)[1])*10
  const hits=y=>[880-slice,880,880+slice].map(z=>
    z+(v-offset+width/2-y)*rise/depth>=h-height/2 && z+(v-offset-width/2-y)*rise/depth<=h+height/2)
  assert.ok(x<routeX && routeX<u && to<10980 && from>12550)
  assert.deepEqual(hits(10980),[false,false,true])
  for(const y of [11780,12550]) assert.deepEqual(hits(y),[false,false,false])
  assert.match(level,/beam\.set_editor_property\("tags",.*Role\.Canopy[^]*beam\.attach_to_actor\(roof,"",keep,keep,keep,False\)/)
  assert.match(level,/set_cast_hidden_shadow\(True\)/)
  assert.match(check,/ComponentMobility\.STATIC[^]*BlockAll[^]*set_actor_hidden_in_game\(True\)[^]*expect\(ray\([^]*unbound porch beam/)
  const cut=view.slice(view.indexOf('void APineveilController::SurveyView()'))
  assert.match(cut,/Watched=VisibleWatch\(\);[^]*Subject \? Watched->GetActorLocation\(\) : Player/)
  assert.match(stage,/HousemateVisible=Other && SurveySight\(\*Other,70\)/)
  assert.match(view,/if \(Person==SurveyResident.Get\(\)\) return SurveyVisible \? Person : nullptr;[^]*Person==Housemate.Get\(\) && HousemateVisible \? Person : nullptr/)
  assert.match(stage,/InSurvey\(\) \? VisibleWatch\(\) : nullptr;[^]*Watched->GetActorLocation\(\)/)
  assert.match(cut,/GetAttachParentActor\(\)[^]*Include\(Root\)[^]*GetAttachedActors\(Children,true,false\)[^]*Child->ActorHasTag\(TEXT\("Role.Canopy"\)\)\) Include\(Child\)/)
  assert.match(cut,/!Next\.Contains\(Weak\)[^]*!Cutaway\.Contains\(Weak\)/)
  assert.doesNotMatch(cut,/SetActorEnableCollision|SetCollision|Role.Joinery|Role.Leaf/)
  assert.match(stage,/SurveyVisible=PrivateWashUser\(\)!=SurveyResident.Get\(\) && SurveySight\(70\)/)
  const sight=stage.split('::SurveySight(const ACharacter& Person,double Height) const')[1].split('\n}')[0]
  assert.doesNotMatch(sight,/Cutaway/)
  assert.match(sight,/PrivateWashUser\(\)==&Person[^]*Ray.AddIgnoredActor\(&Person\)[^]*Person.GetActorLocation\(\)\+OffsetZ/)
  assert.match(view,/if \(Game.Watching\) return WatchTarget.Get\(\);[^]*!CanPick \|\| !PickSurvey\(Hit\)/)
  assert.match(stage,/!WatchTarget.IsValid\(\)\) WatchResident\(nullptr\)/)
  assert.match(ground,/OpenSky[^]*ECC_WorldStatic/)
})

test('N01 关卡生成和复查按同版房屋核对雨膜，打包必须包含新旧住宅的四张固定图纸',async()=>{
  const [script,build,draw,level,check]=await Promise.all([
    '../tools/native-pc.ps1','Source/Pineveil/Pineveil.Build.cs','Source/Pineveil/ManorPlan.cpp',
    'Content/Python/n01_level.py','Content/Python/n01_check.py'
  ].map(text))
  const index=script.slice(script.indexOf('function Assert-NativePayload'),script.indexOf("if ($Action -eq 'Verify')"))
  const sheets=[...index.matchAll(/'([^']+\.png)'/g)].map(m=>m[1])
  assert.deepEqual(sheets,['Pineveil-01-1.png','Pineveil-01-2.png','PV-01-N01-1.png','PV-01-N01-2.png'])
  for(const prefix of ['Pineveil-01-','PV-01-N01-']){
    assert.ok(build.includes('$(ProjectDir)/Plans/'+prefix))
    assert.ok(draw.includes(prefix+'%d.png'))
  }
  assert.ok(index.includes('if ($plans.Count) { throw')&&script.includes('Assert-NativePayload $folder'))
  assert.ok(script.includes('$report.revision -cne $house.revision')&&script.includes('$report.soilFinishes -ne $report.expectedSoilFinishes'))
  assert.ok(level.includes('expectedSoilFinishes=sum(1 for _ in soil_finishes(plan))'))
  assert.ok(check.includes('expectedSoilFinishes=len(expected)')&&check.includes('panels=={k for k,*_ in expected}'))
})

test('N01 隔离试玩记录读写结果与镜头，物件随当前手持姿态更新',async()=>{
  const [play,save,stage,run,view]=await Promise.all(['PineveilPlay','ManorSurveyCheckpoint',
    'ManorStage','ManorRunCheck','ManorSurvey'].map(name=>text('Source/Pineveil/'+name+'.cpp')))
  assert.match(play,/Ready=BindSurvey\(\);[^]*if \(Ready && ManualQA\)[^]*N01 bound-ms=/)
  assert.match(play,/Press\(EKeys::F6\)[^]*if \(ManualQA\)[^]*N01 request-ms=[^]*OpenLevel/)
  assert.ok(run.includes('GetPlayerViewPoint(Eye,Direction)')&&run.includes('Sun->Intensity,Sky->Intensity'))
  assert.match(save,/if \(!ManualQA\) return;[^]*Adjusted\.Sort\(\);[^]*checkpoint=%s[^]*GetNavAgentLocation\(\)[^]*int32\(Game.CanReadPlan\(\)\)/)
  assert.equal(save.match(/ReportCheckpoint\(\);/g)?.length,2)
  assert.match(save,/if \(!UGameplayStatics::SaveGameToSlot\([^]*?return;\s*\}\s*#if !UE_BUILD_SHIPPING\s*ReportCheckpoint\(\);/)
  assert.match(save,/PlaceWalker\(\*SurveyPawn[^]*SurveyPose\(\);[^]*SurveyView\(\);\s*#if !UE_BUILD_SHIPPING\s*ReportCheckpoint\(\);/)
  assert.match(stage,/PlayerMotion\.ForPose\(Game.Player\),Game.Holding\(\)[^;]*;\s*if \(Game.CanReadPlan\(\)\) ShowPlan\(\);/)
  assert.ok(stage.includes('ResidentMotion.ForPose(Game.Father),Game.Dishes.Loan()>=0'))
  assert.match(view,/SurveyInteract\(Mouse\);\s*SurveyPose\(\);/)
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

test('N01 家庭一天的作息变化使用同一份有序时刻，三餐与昼夜交界精确到分钟',async()=>{
  const [family,rules,service]=await Promise.all(['ManorFamily.h','ManorFamily.cpp','ManorService.h']
    .map(file=>text('Source/Pineveil/'+file)))
  const times=Object.fromEntries([...family.matchAll(/\b(\w+)=(\d+)\b/g)].map(([,k,v])=>[k,Number(v)]))
  const changes=rules.match(/double Times\[\]=\{([^}]+)\}/)[1].trim().split(/,\s*/)
  assert.deepEqual(changes.map(key=>times[key]),[
    360,390,520,720,780,835,855,960,1080,1200,1215,1320
  ])
  for(const key of changes)assert.ok(family.includes('Minute>='+key)||family.includes('Minute<'+key)||
    rules.includes('Minute>='+key)||rules.includes('Minute<'+key),key)
  const windows=['Breakfast','Lunch','Supper'].map(key=>[times[key],times[key+'End']])
  assert.deepEqual(windows,[[390,520],[720,855],[1080,1215]])
  assert.match(service,/Group\[I\].Person.Choose\(S.Home,S.Day,S.Minute,false\);[^]*?Family::NextChange\(S.Minute\)[^]*?AtStation\(S,Span,A,Clear\);[^]*?S.SetMinute\([^]*?Plan\(\);/)
  assert.equal(service.match(/S\.SetMinute\(/g)?.length,1)
  assert.ok(service.includes('Priority(B)>Priority(A)') && service.includes('A.Slot==B.Slot'))
  assert.ok(service.includes('else Home.Settle(S.Home,Minutes,There,OnDuty)'))
  assert.ok(rules.includes('Arrived && Task==Occupation::Rest && !Working'))
  assert.ok(rules.includes('Task==Occupation::Drink && !Drinks') && rules.includes('!Portions || ServedDay!=Day'))
})

test('N01 户外结算和原宅共用日历，读图、行走、缺失工位都经过同一时钟',async()=>{
  const source=file=>text('Source/Pineveil/'+file)
  const [play,survey,resident,slots,ecology]=await Promise.all([
    'PineveilPlay.cpp','ManorSurvey.cpp','ManorSurveyResident.cpp','ManorSlots.cpp','ManorEcology.cpp'
  ].map(source))
  assert.match(play,/if \(Suspended\) Game\.Playing=true;\s*else\s*\{\s*Game\.Start\(\);\s*BeginYard\(\);/)
  assert.match(survey,/Game\.Playing=true;\s*BeginYard\(\);/)
  assert.equal(play.match(/Game\.Step\(/g)?.length,2)
  assert.equal(play.match(/Game\.Step\([^;]*;\s*SettleYard\(\);/g)?.length,2)
  assert.equal(resident.match(/SettleYard\(\);/g)?.length,1)
  assert.ok(slots.includes('Yard->AdvanceTo(Game,WorldSeed,') && slots.includes('Other ? &Pen.Stock.Reserve : nullptr'))
  assert.ok(ecology.includes('Through>End || End-Through>1440') && ecology.includes('while (Through<End)'))
})

test('N01 户外段按版本验长，原宅保留旧档入口，重启比对覆盖完整载荷',async()=>{
  const source=file=>text('Source/Pineveil/'+file)
  const [fields,slots,record,checkpoint,check]=await Promise.all([
    'ManorEcologySave.h','ManorSlots.cpp','ManorSurveySave.h','ManorSurveyCheckpoint.cpp','ManorRunCheck.cpp'
  ].map(source))
  const schema=fields.match(/enum Field : int\s*\{([^}]+)\}/)[1].trim().split(/,\s*/)
  assert.deepEqual(schema,('Schema Seed Through Surface Tank Tub Grain Valve Cut Egg Charges '+
    'TomatoWater TomatoGrowth TomatoChill GreensWater GreensGrowth GreensChill '+
    'Generation Age Hunger Thirst Health Illness Cold Heat Damage Meal Death Cleared Cause NestDay Layer Phase Fields').split(' '))
  assert.match(record,/UPROPERTY\(SaveGame\)\s*TArray<double> OutdoorData;/)
  assert.match(checkpoint,/FamilyWithYard=2;/)
  assert.ok(fields.includes('HenFields=Cause-Generation+1') && fields.includes('LegacyFields=NestDay'))
  assert.match(checkpoint,/WithYard \? int32\(Manor::EcologySave::Fields\) : 0;/)
  assert.ok(checkpoint.includes('OldYard=WithYard && Record->OutdoorData.Num()==Manor::EcologySave::LegacyFields'))
  assert.ok(checkpoint.includes('if (!OldYard && Record->OutdoorData.Num()!=YardCount) return;'))
  assert.ok(checkpoint.includes('!WithPen && Record->OutdoorData[Manor::EcologySave::Phase]!=0'))
  assert.ok(slots.includes('OldDuskEnvelope,HeaderBytes)==0') && slots.includes('Old ? OldYardBytes : YardBytes'))
  assert.match(checkpoint,/!RestoreYard\(Saved,Record->OutdoorData\)\)\s*\{\s*Rollback\(\);\s*return;\s*\}\s*WalkTo.Reset\(\);\s*Game=Saved;/)
  assert.match(slots,/if \(Values.IsEmpty\(\)\)\s*\{\s*Yard.Reset\(\);\s*WorldSeed=0;/)
  assert.ok(slots.includes('Payload!=HeaderBytes+int32(sizeof(Fields))+YardBytes'))
  for(const name of ['Legacy','Family','Hygiene','Room','Crockery','Setting','Plan','Digest'])
    assert.ok(slots.includes('Size!=Manor::Session::'+name+'Fields*'),name)
  assert.match(slots,/Crc!=FCrc::MemCrc32\(Bytes.GetData\(\),Payload\)[^]*?Saved.Restore\([^]*?!RestoreYard\(Saved,Values\)\) return false;\s*Game=Saved;/)
  assert.match(check,/!Yard.IsSet\(\) \|\| !SlotPayload\(Bytes\)[^]*?FCrc::MemCrc32\(Bytes.GetData\(\),Bytes.Num\(\)\)/)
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
  const slots=await source('ManorSlots.cpp')
  assert.ok(slots.includes('Session::DigestFields') && verify.includes('!Game.Bath.HasBasin'))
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

test('N01 家庭步程跟随每人位移，停步、遮挡与读档不串人',async()=>{
  const source=file=>text('Source/Pineveil/Manor'+file)
  const [stride,walk,input,load,stage,rule]=await Promise.all([
    source('Stride.h'),source('SurveyResident.cpp'),source('Survey.cpp'),
    source('SurveyCheckpoint.cpp'),source('Stage.cpp'),text('Tests/ManorRules.cpp')])
  assert.match(walk,/Other \? HousemateMotion : ResidentMotion;\s*Motion.Track\(Body,[^;]*Person.GetVelocity\(\)[^;]+;\s*if \(WashUser/)
  assert.equal(input.match(/PlayerMotion\.Track\(/g)?.length,1)
  assert.doesNotMatch(stage,/\.Track\(|HousemateMotion|Body\.Travel\s*=/)
  for(const who of ['Player','Resident','Housemate']) assert.ok(load.includes(who+'Motion={};'))
  assert.match(load,/PlaceWalker\(\*Companion[^]*HousemateMotion=\{\};[^]*SurveyPose\(\);/)
  assert.ok(stage.includes('ResidentMotion.ForPose(Game.Father)')&&stage.includes('PlayerMotion.ForPose(Game.Player)'))
  assert.match(stride,/if \(Body.Moving\)[^]*WalkCm\+=By.Length\(\);[^]*StillSeconds\+=Seconds/)
  assert.ok(rule.includes('Separate.ForPose(Peer).Travel==5')&&rule.includes('Body.Travel==44'))
})

test('N01 家庭缺水或饥饿仅从跨过阈值时减缓恢复，劳动仍按时长计',async()=>{
  const tick=await text('Source/Pineveil/ManorFamily.cpp')
  const checks=await text('Tests/ManorServiceChecks.h')
  assert.ok(tick.includes('const double Both=Fed<Hydrated ? Fed : Hydrated;'))
  assert.match(tick,/RecoveryMinutes=\.5\*\(Minutes\+\(Both>0 \? Both : 0\)\);[^]*Working \? Minutes\*\.113 : -Rate\*RecoveryMinutes/)
  assert.ok(checks.includes('Once.Tick(2,false,true,false)')&&checks.includes('Pieces.Tick(.5,false,true,false)'))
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
test('N01 西翼加宽，主角北卧有电脑桌、衣柜和推理板，撤除独立相册柜，固定图不含陈设',async()=>{
  const plan=JSON.parse(await text('Content/Python/homestead_n01.json'))
  const decor=JSON.parse(await text('Content/Python/n01_interiors.json'))
  assert.deepEqual([plan.house,plan.edition,plan.revision],['PV-01','N01',2])
  assert.deepEqual([decor.house,decor.edition],[plan.house,plan.edition])
  const zone=name=>plan.zones.find(r=>r[1]===name).slice(2,6)
  const area=([x,y,u,v])=>(u-x)*(v-y)
  const room=zone('主角卧室')
  assert.equal(area(room),19453200)
  assert.ok(area(zone('主卧'))>area(room))
  assert.ok(area(zone('书房'))>=4260*3940)
  const inside=([x,y,u,v])=>room[0]<=x && room[1]<=y && u<=room[2] && v<=room[3]
  for(const name of ['worktop','wardrobe','deductions']){
    const r=decor.joinery.find(a=>a[0]===name)
    assert.ok(r && inside(r.slice(2)),name)
    assert.ok(!JSON.stringify(plan).includes('"'+name+'"'))
  }
  assert.doesNotMatch(JSON.stringify(decor),/album|archive/i)
  assert.deepEqual(decor.mounts.worktop.map(row=>row[1]),['WritingDesk','Monitor','Keyboard','Mouse','Tower'])
  for(const rows of Object.values(decor.mounts))
    for(const [,mesh] of rows)await packageHeader('Content/Pineveil/Daily/Furniture/N01_'+mesh+'.uasset')
  const ids=decor.items.map(r=>r[0])
  assert.equal(new Set(ids).size,ids.length)
  const placed=id=>decor.items.find(r=>r[0]===id)
  for(const id of ['pcChair','player']){
    const [,mesh,,x,y]=placed(id)
    assert.ok(inside([x,y,x,y]))
    assert.equal(mesh,placed(id==='pcChair'?'dining_east':'guest')[1])
  }
  assert.equal(decor.trips.length,7)
  assert.equal(plan.doors.filter(d=>d[4]).length,12)
  assert.equal(plan.windows.length,14)
})

test('N01 和 Dusk 是独立关卡，读图只打包固定结构双页',async()=>{
  const pack=await text('Config/DefaultGame.ini')
  for(const id of ['N01','Dusk']){
    await packageHeader('Content/Pineveil/Daily/'+id+'.umap')
    assert.ok(pack.includes('MapsToCook=(FilePath="/Game/Pineveil/Daily/'+id+'")'))
  }
  for(const bed of ['Main','Second'])
    await packageHeader('Content/Pineveil/Daily/Furniture/N01_'+bed+'_bedroom.uasset')
  const build=await text('Source/Pineveil/Pineveil.Build.cs')
  assert.ok(build.includes('$(ProjectDir)/Plans/PV-01-N01-') && !/N01-(fit|review|compare)/.test(build))
  for(const page of [1,2]){
    const bytes=await readFile(new URL('../output/pdf/PV-01-N01-'+page+'.png',base))
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[3638,2573])
    assert.equal(bytes.toString('ascii',bytes.length-8,bytes.length-4),'IEND')
  }
})
test('落盘地图的回读记录与 N01 房屋版本、家具局部轴和实际碰撞支撑一致',async()=>{
  const {createHash}=await import('node:crypto')
  const plan=JSON.parse(await text('Content/Python/homestead_n01.json'))
  const fit=JSON.parse(await text('Content/Python/n01_interiors.json'))
  const log=JSON.parse(await text('../output/pdf/PV-01-N01-scene.json'))
  const map=await readFile(new URL('Content/Pineveil/Daily/N01.umap',base))
  assert.equal(createHash('sha256').update(map).digest('hex'),log.mapSha256)
  assert.equal(log.revision,plan.revision)
  assert.deepEqual([log.ok,log.rendered,log.errors],[true,false,[]])
  assert.deepEqual([log.openings,log.windows,log.routes],[plan.doors.length,plan.windows.length,fit.trips.length])
  assert.equal(Object.keys(log.items).length,fit.items.length)
  for(const [id,mesh,role,x,y,turn,z=0] of fit.items){
    const observed=log.items[id]
    const [axis,u,v,h]=fit.axesCm[mesh]??[0,0,0,0]
    const t=turn*Math.PI/180
    const pivot=[x/10-u*Math.cos(t)+v*Math.sin(t),y/10-v*Math.cos(t)-u*Math.sin(t),z/10-h]
    assert.ok(observed.mesh.endsWith('.'+mesh),id)
    assert.ok(observed.origin.every((n,i)=>Math.abs(n-pivot[i])<.01),id)
    assert.ok(Math.abs(Math.cos((observed.yaw-turn+axis)*Math.PI/180)-1)<1e-6,id)
    if(role==='Dish')assert.equal(log.contacts['pantry@'+[x,y,z].join(',')],true)
    if(role==='Bed')assert.equal(log.contacts[id+'@'+[x,y,490].join(',')],true)
  }
  assert.equal(Object.keys(log.lights).length,plan.zones.length)
  assert.equal(log.furnishing,fit.furnishing)
  assert.equal(Object.keys(log.mounts).length,Object.values(fit.mounts).flat().length)
  for(const [group,parts] of Object.entries(fit.mounts)){
    for(const [part,stock,,dx,dy,z,turn] of parts){
      const obj=log.mounts[group+'.'+part]
      assert.ok(obj.mesh.endsWith('.N01_'+stock))
      assert.ok(obj.finishes.length && obj.finishes.every(Boolean))
      assert.ok(obj.triangles>1000)
      assert.ok(Math.abs((obj.centre[2]-obj.extent[2])*10-z)<.6)
      assert.ok(Math.abs(Math.cos((obj.yaw-turn)*Math.PI/180)-1)<1e-6)
    }
  }
  assert.equal(log.mounts['worktop.desk'].extent[2],38)
  assert.ok(log.mounts['worktop.keyboard'].triangles>10000)
  assert.equal(log.mounts['wardrobe.case'].mesh,log.mounts['cedar.case'].mesh)
  assert.equal(log.mounts['fixture0.vessel'].mesh,log.mounts['fixture15.vessel'].mesh)
  for(const [purpose,owner,dx,dy] of fit.service){
    const [,,,x,y,yaw]=fit.items.find(row=>row[0]===owner)
    const a=yaw*Math.PI/180
    const [u,v]=log.service[purpose]
    assert.ok(Math.hypot(x+dx*Math.cos(a)-dy*Math.sin(a)-10*u,y+dx*Math.sin(a)+dy*Math.cos(a)-10*v)<.1)
  }
  assert.equal(Object.keys(log.contacts).length,22)
  assert.ok(Object.values(log.contacts).every(Boolean))
})

test('N01 用角色胶囊核对闭门、开口、占道、住宅路线与家庭活动，碰撞策略与控制器一致',async()=>{
  const log=JSON.parse(await text('../output/pdf/PV-01-N01-scene.json'))
  const plan=JSON.parse(await text('Content/Python/homestead_n01.json'))
  const fit=JSON.parse(await text('Content/Python/n01_interiors.json'))
  const live=await text('Source/Pineveil/ManorSurvey.cpp')
  assert.deepEqual(log.pawnSweeps,{
    closed:2*plan.doors.filter(d=>d[4]).length,open:2*plan.doors.length,
    journey:2*fit.trips.reduce((n,path)=>n+path.length-1,0),work:8,seat:2,occupied:2
  })
  // Preserve the initial simple collision failures as diagnostic history.
  // Future assets may make the convex hulls accurate enough to retire this fallback.
  for(const [,a,b,gap,id] of log.simpleCollision){
    assert.ok(log.items[id] && gap>0 && a.length===2 && b.length===2)
  }
  assert.ok(live.includes('Capsule->bTraceComplexOnMove=true') && live.includes('Capsule->SetCapsuleSize(20,88)'))
  for(const [id] of fit.service)assert.ok(live.includes('"use.'+id+'"'))
})

test('N01 日常工位落在对应生活区，站立胶囊不越过房间边界',async()=>{
  const level=JSON.parse(await text('../output/pdf/PV-01-N01-scene.json'))
  const plan=JSON.parse(await text('Content/Python/homestead_n01.json'))
  const source=file=>text('Source/Pineveil/'+file)
  const input=await source('ManorSurvey.cpp')
  const radius=Number(input.match(/SetCapsuleSize\((\d+),/)?.[1])*10
  assert.ok(radius>0 && plan.units==='mm')
  const destination={Store:'厨房',Prep:'厨房',Serve:'餐厅',Pause:'起居室'}
  assert.deepEqual(Object.keys(level.service).sort(),Object.keys(destination).sort())
  for(const [key,room] of Object.entries(destination)){
    const [x,y]=level.service[key].map(cm=>10*cm)
    const [,,left,top,right,bottom]=plan.zones.find(row=>row[1]===room)
    assert.ok(Math.min(x-left,y-top,right-x,bottom-y)>=radius,key+' '+room)
  }
  const resident=await source('ManorSurveyResident.cpp')
  assert.match(resident,/Routine::AdvanceGroup\(Game,Seconds,People,Other \? 2 : 1,Together\)\) return;\s*SettleYard\(\);\s*WalkResident\(/)
  assert.match(resident,/if \(Contact==INDEX_NONE\)\s*\{\s*Route.Cancel\(\);\s*Walk->StopMovementImmediately/)
  assert.match(input,/UpdateResident\(Dt\);\s*if \(Yard.IsSet\(\)\) Garden.SampleFeet\([^;]+;\s*SurveyPose\(\);/)
  assert.ok(input.includes('Game.Home.BeginCare(SurveyCanCare())') && input.includes('CareAt(At,Scale)'))
  const stage=await source('ManorStage.cpp')
  assert.match(stage,/SurveyPose\(\)\s*\{\s*UpdateDaylight\(\);/)
  assert.ok(stage.includes('SunAt(Game.Day,Game.Minute)'))
  const checkpoint=await source('ManorSurveyCheckpoint.cpp')
  assert.match(checkpoint,/Record->bWatching=Game.Watching;[^]*Game.Watching=!Legacy && Record->bWatching;/)
  assert.match(checkpoint,/SurveyPose\(\);[^]*CareContact\([^]*Watched=VisibleWatch\(\)[^]*Watched->GetActorLocation\(\)/)
})
test('户外单栏产蛋受年龄、当日进食与身体状况限制，独立反例必须随规则交付',async()=>{
  const [code,cases]=await Promise.all([text('Source/Pineveil/ManorEcology.cpp'),text('Tests/ManorEcologyRules.cpp')])
  const lays=code.slice(code.indexOf('bool Hen::Lays'),code.indexOf('Ecology::Ecology'))
  for(const bound of ['AgeDays<FirstLayAgeDays','AgeDays>=LastLayDays','LastMeal!=Day','Hunger>55',
    'Health<65','Thirst>20','Illness>=25']) assert.ok(lays.includes(bound),bound)
  for(const sample of ['!Unfed.TakeEgg(Seed)','AgeDays=182','AgeDays=183','AgeDays=Check.Bird.LastLayDays',
    'Thirst=21','Illness=25','Yard.TakeEgg(Seed) && !Yard.TakeEgg(Seed)'])
    assert.ok(cases.includes(sample),sample)
})

test('N01 鸡栏入口从实际点击取得组件，缺件、运动和失焦打断，不扫描全场',async()=>{
  const [survey,action,play,station,resident]=await Promise.all([
    'ManorSurvey.cpp','ManorSurveyActions.cpp','PineveilPlay.cpp','ManorPenStation.cpp','ManorSurveyResident.cpp'
  ].map(file=>text('Source/Pineveil/'+file)))
  assert.match(survey,/!Coop \|\| DuplicateCoop \|\| !Pen.Bind\(\*Coop\)/)
  assert.ok(action.includes('Pen.Select(Target,*SurveyPawn,Game,Yard.GetValue(),WorldSeed)'))
  assert.ok(survey.includes('!Step.IsNearlyZero() || WalkTo.IsSet() || !Yard.IsSet()'))
  assert.ok(survey.indexOf('UpdateResident(Dt)')<survey.indexOf('Pen.Hold('))
  assert.match(play,/InterruptClock\(\)\s*\{\s*Pen.Work.Cancel\(\);/)
  assert.ok(play.includes('else { Pen.Work.Cancel(); Crops.Cancel(); Carry.Cancel(); PendingSlot=nullptr; }') && resident.includes('SettleYard();'))
  assert.match(survey,/SurveyPose\(\);\s*if [^\n]+Pen.Refresh\(/)
  for(const key of ['Hopper','Tap','Gate','Hen','ReserveHen','Egg','StoredEgg'])
    assert.ok(station.includes('"Pen.'+key+'"'))
  const point=await text('Source/Pineveil/ManorWorkPoint.h')
  assert.ok(station.includes('Point.Contact(Player,Game)'))
  for(const check of ['LastMinute==Yard->Through','IsMovingOnGround()','GetVelocity()',
    'Fit.CanReach(','Hit.GetComponent()==Target','!AtControl(Eye)','!AtControl(Shoulder)',
    'Rack.IsValidIndex(Stock.Eggs)','InReach(Slot)']) assert.ok((station+point).includes(check),check)
  assert.doesNotMatch(station,/SpawnActor|TActorIterator|GetAllActors|SetActorLocation|TakeEgg\(/)
})

test('N01 鸡栏库存按槽位和代次验收，旧档不补发，结算只在连续接触后发生',async()=>{
  const [save,rule,eco,header,checks,run]=await Promise.all([
    'Source/Pineveil/ManorSurveyCheckpoint.cpp','Source/Pineveil/ManorPen.h','Source/Pineveil/ManorEcology.cpp',
    'Source/Pineveil/ManorSurveySave.h','Tests/ManorPenChecks.h','Tests/ManorEcologyRules.cpp'
  ].map(text))
  for(const key of ['PenId','ReserveHens','RackEggs']) assert.ok(header.includes(key))
  assert.doesNotMatch(header,/PenWork|PenUse|Started/)
  assert.ok(save.includes('FamilyWithPen=3') && save.includes('Record->PenId!=Pen.Id'))
  assert.ok(save.includes('Stored.Eggs!=0 || Stored.Occupied()'))
  assert.ok(save.includes('FamilyWithReserve=4') && save.includes('!Fields::ReadReserve('))
  const archive=await text('Source/Pineveil/ManorEcologySave.cpp')
  assert.match(archive,/if \(Legacy\)[\s\S]*if \(Balance==1\) Candidate=Hen::Arrive\(SavedSeed,2\);/)
  assert.ok(archive.includes('!ReadHen(V+1,HenFields,SavedSeed,Day,2,Candidate)'))
  assert.ok(archive.includes('H.AgeDays>LastAgeDay') && rule.includes('Generation==2 || Bowl==0'))
  assert.doesNotMatch(rule,/Hen::Arrive|\bReceive\(/)
  for(const clause of ['!Box.Fits(1,1,0)','!Saved.Occupied()','Saved.Bowl==Box.Bowl','S.Day+10,Saved'])
    assert.ok(checks.includes(clause),clause)
  assert.ok(save.includes('Record->FamilyVersion!=FamilyWithPen && Record->ReserveHens!=0'))
  assert.ok(rule.includes('Y.Bird=Reserve;') && rule.includes('Reserve={};') && !rule.includes('Y.Replace('))
  assert.ok(save.indexOf('Stored.Fits(')>0 && save.indexOf('Stored.Fits(')<save.indexOf('Before.Add('))
  assert.ok(save.indexOf('Pen.Stock=Stored;')>save.indexOf('!RestoreYard('))
  for(const clause of ['!S.Holding()','!S.Home.Helping','!S.Player.Moving','Y.Through==','S.Day!=Day',
    'Generation!=Y.Bird.Generation','Stock.Eggs>=Places || !Y.TakeEgg(Seed)','Stock.Transfer(Y)','Stock.Tend(Y)'])
    assert.ok(rule.includes(clause),clause)
  assert.match(rule,/S.Minute-Started<Minutes[\s\S]*Cancel\(\);\s*return Apply\(Due,Y/)
  assert.ok(eco.includes('Trough>0 && Bird.Lays(') && eco.includes('EggTaken<Day') && eco.includes('!EggAvailable(Seed)'))
  assert.match(eco,/bool Ecology::EggAvailable\(unsigned\) const\s*\{\s*return Nest.Phase==EggPhase::Laid;\s*\}/)
  assert.ok(checks.includes('Loaded.Nest.Day==2 && Loaded.Nest.Layer==1') && checks.includes('!Y.TakeEgg(Key)'))
  assert.ok(archive.includes('V[Schema]!=(Old ? 1 : Version)') && archive.includes('!Old && Count!=Fields'))
  assert.ok(archive.includes('Slot.Phase==EggPhase::Taken)!=(Next.EggTaken>=Slot.Day)'))
  assert.ok(eco.includes('Minute==1440 || !Bird.Alive()') && checks.includes('Dry.Trough>0 && !Dry.EggAvailable(Key)'))
  assert.ok(checks.includes('!Save::Restore(Archive,Save::LegacyFields,S,ReadKey,Old)') &&
    checks.includes('!Save::Restore(Archive,Save::Fields,S,ReadKey,Old)'))
  assert.ok(run.includes('if (int Line=PenChecks()) return Line;'))
  for(const check of ['!Hold(1,false)','!Box.Fits(0,1,1)','!Hold(.5) && !Y.Valve','Y.Bird.Generation==2','EcologySave::Store('])
    assert.ok(checks.includes(check),check)
})

test('N01 分区水膜只读真实承托，着色、时钟和读档各有单一入口',async()=>{
  const [grid,save,level,slots,inspect,assemble,air,run]=await Promise.all([
    'Source/Pineveil/ManorGround.cpp','Source/Pineveil/ManorSurveyCheckpoint.cpp',
    'Source/Pineveil/ManorSurvey.cpp','Source/Pineveil/ManorSlots.cpp',
    'Source/Pineveil/ManorInspector.cpp','Content/Python/n01_level.py',
    'Source/Pineveil/ManorWeather.cpp','Tests/ManorEcologyRules.cpp'
  ].map(text))
  assert.match(assemble,/M_Litter[\s\S]*block\(\*face,solid=False\)/)
  const runner=await text('../tools/native-pc.ps1')
  assert.match(runner,/office\.lock[\s\S]*if \(\$RequireSoilFilm\)[\s\S]*M_Litter\.uasset[\s\S]*PINEVEIL_REQUIRE_SOIL[\s\S]*report\.soilFinishes/)
  assert.match(assemble,/PINEVEIL_REQUIRE_SOIL[\s\S]*raise RuntimeError[\s\S]*api\.save_map/)
  assert.match(grid,/Cell\.Face\.IsValid\(\)[\s\S]*CreateDynamicMaterialInstance\(0\)[\s\S]*Soil->SetVisibility\(false\)/)
  assert.ok(grid.includes('Hit.GetComponent()!=Support.Get()') && grid.includes('Move->CurrentFloor.IsWalkableFloor()'))
  assert.match(level,/UpdateResident\(Dt\);\s*if .*Garden.SampleFeet\(\*SurveyPawn,\*SurveyResident/)
  assert.match(slots,/AdvanceTo\(Game,WorldSeed,[\s\S]*Garden.Advance\(Yard.GetValue\(\),WorldSeed\)/)
  assert.ok(grid.includes('Cursor==Yard.Through') && grid.includes('Yard.SurfaceAt(Sample,Seed'))
  assert.ok(grid.includes('Cell.Film.Wetness==Other.Wetness') && grid.includes('Cell.Film.Throughfall==Other.Throughfall'))
  assert.doesNotMatch(grid,/TActorIterator|GetAllActors|Preview|IsHidden\(/)
  assert.doesNotMatch(inspect,/\.Advance\(|\.Settle\(|\.SampleFeet\(|SetScalarParameterValue/)
  assert.match(air,/End<Through \|\| End-Through>1440/)
  assert.match(save,/Garden.Store\([\s\S]*Garden.Accepts\([\s\S]*Before.Add\([\s\S]*!RestoreYard\([\s\S]*Garden.Restore\(/)
  for (const guard of ['Id!=Layout','Values.Num()!=1+Plots.Num()','Values[0]!=Through',
    'Values[I]>=0 && Values[I]<=1','Values.IsEmpty() ? Yard->SurfaceWetness']) assert.ok(grid.includes(guard),guard)
  assert.ok(run.includes('if (int Line=GroundChecks()) return Line;'))
})

test('N01 走路复用 UE 异步完整路径，导航尺寸与两人胶囊一致',async()=>{
  const source=file=>text('Source/Pineveil/'+file)
  const [settings,level,walker,route,layout,fixtures,save]=await Promise.all([
    text('Config/DefaultEngine.ini'),source('ManorSurvey.cpp'),source('ManorSurveyResident.cpp'),
    source('ManorNavigation.cpp'),text('Content/Python/n01_level.py'),
    source('ManorSurveyActions.cpp'),source('ManorSurveyCheckpoint.cpp')
  ])
  const [,radius,half]=level.match(/SetCapsuleSize\((\d+),(\d+)\)/)
  const step=Number(level.match(/MaxStepHeight=(\d+)/)[1])
  assert.ok(settings.includes('RuntimeGeneration=Dynamic') && settings.includes('bWholeWorldNavigable=False'))
  const [,r,h,s]=settings.match(/AgentRadius=(\d+\.?\d*),AgentHeight=(\d+\.?\d*),AgentStepHeight=(\d+\.?\d*)/)
  assert.deepEqual([+r,+h,+s],[+radius,2*half,step])
  assert.ok(layout.includes('"floor","Floor"') && level.includes('FManorNavigation::BindFloor(GetWorld(),Floor)'))
  assert.ok(route.includes('OnNavigationBoundsUpdated') && route.includes('FindPathAsync('))
  assert.ok(route.includes('SetAllowPartialPaths(false)') && route.includes('!Found->IsPartial()'))
  assert.ok(route.includes('EnableRecalculationOnInvalidation(false)') && route.includes('if (Waiting())'))
  assert.ok(route.includes('if (!Path && !Direct)') && route.includes('[Answer=Pending]'))
  assert.doesNotMatch(route,/SetActorLocation|Teleport|Service::|GetAllActors|TActorIterator/)
  assert.doesNotMatch(walker,/GuestSide|Position\(Routine::Serve\)|const bool Transfer/)
  assert.ok(walker.includes('Other ? HousemateRoute : ResidentRoute') && walker.includes('Route.Direction(Person,') && level.includes('ClickRoute.Direction('))
  for(const who of ['ResidentRoute','HousemateRoute','ClickRoute']){
    assert.ok(fixtures.includes(who+'.ObstacleChanged()'))
    assert.ok(save.includes(who+'.Cancel()'))
  }
})
test('N01 小物按现有独立组件和槽位绑定，两个重叠高度的物件不能按平面中心选取',async()=>{
  const [cfg,layout,data,bind,view,people]=await Promise.all([
    text('Config/DefaultGame.ini'),text('Content/Python/n01_interiors.json').then(JSON.parse),
    text('../output/pdf/PV-01-N01-scene.json').then(JSON.parse),text('Source/Pineveil/ManorCarry.cpp'),
    text('Source/Pineveil/ManorSurveyActions.cpp'),text('Content/Python/household.json').then(JSON.parse)
  ])
  const rows=[...cfg.matchAll(/^\+Portable=(\w+),(\d+),(\w+)\s*$/gm)].map(([,id,n,base])=>[id,+n,base])
  const articles=layout.items.filter(row=>row[2]==='Dish')
  assert.deepEqual(rows.map(row=>row[0]).sort(),articles.map(row=>row[0]).sort())
  assert.equal(new Set(rows.map(row=>row[1])).size,10)
  for(const [id,slot,base] of rows){
    const [,,role,x,y,,z]=articles.find(([key])=>key===id)
    assert.equal(role,'Dish')
    assert.equal(slot,id==='plate'?32:id==='sticks'?33:Number(id.slice(4)))
    assert.ok(data.contacts[base+'@'+[x,y,z].join(',')])
    const {centre,extent}=data.items[id]
    assert.ok(Math.abs(centre[2]-extent[2]-z/10)<.01 && extent[2]>.05)
    assert.ok(data.items[base] && layout.items.some(row=>row[0]===base && row[2]==='Storage'))
  }
  const {bowl1:a,bowl5:b}=data.items
  assert.equal(a.mesh,b.mesh)
  assert.deepEqual(a.centre.slice(0,2),b.centre.slice(0,2))
  assert.ok(a.centre[2]+a.extent[2]<b.centre[2]-b.extent[2])
  assert.equal(cfg.match(/^KeeperId=(\w+)/m)[1],people.keeper.asset)
  if(!people.keeper.motion_approvals?.reach) assert.doesNotMatch(cfg,/^\+CarryTake=/m)
  assert.match(bind,/Bound\.Contains\(Entry.Id\)[^]*Items.Num\(\)!=Articles.Num\(\)\) return false/)
  assert.match(bind,/Articles.FindRef\(Id\).Get\(\)==Mesh[^]*Pair.Value.Object.Get\(\)==Mesh/)
  assert.match(view,/if \(!PickSurvey\(Target\)\) return;[^]*Carry.Select\(Target,\*SurveyPawn,Game\)/)
  assert.doesNotMatch(bind,/bowl\d|pantry|Storage::Dining|Storage::Shelf|\.Top\(/)
})

test('N01 小物先核在场本人和双腕，再交接唯一实物，放下与携行遇阻都不能穿越',async()=>{
  const [motion,geom,level,use,actor,work,tests,clock,read]=await Promise.all([
    'ManorCarryMotion.cpp','ManorCarrySurface.cpp','ManorSurvey.cpp','ManorSurveyActions.cpp',
    'ManorSurveyResident.cpp','ManorWorkPoint.h','../../Tests/ManorServiceChecks.h','PineveilPlay.cpp',
    'ManorSurveyNotice.cpp'
  ].map(name=>text('Source/Pineveil/'+name)))
  assert.match(actor,/Pineveil\/Optimized\/[^]*!BodyPath.StartsWith\(Folder\)/)
  assert.match(motion,/Role.Keeper[^]*GetCurrentActiveMontage\(\)[^]*GetSegmentAtTime[^]*GetFName\(\)!=Item.Take/)
  assert.match(motion,/Attached=Link>=\.999f && Grip>=\.999f[^]*Released=Link<=\.001f && Grip<\.99f/)
  for(const side of ['l','r']) for(const field of ['X','Y','Z','QX','QY','QZ','QW'])
    assert.ok(motion.includes('PV_objectInHand_'+side+'_'+field+'"'))
  assert.match(motion,/GetCurveValue\(Key,Extra\)[^]*!Rotation.IsNormalized\(\)[^]*!Aligned\(Pose,World\)/)
  assert.match(motion,/!Valid \|\| !Attached[^]*Aligned\(Pose,Origin\)[^]*Rest\(Item,Item.Base,Origin\)[^]*Transfer\(Slot,true/)
  assert.match(motion,/Landing && Released[^]*Clear\(Item,Next,true\)[^]*SetActorTransform\(Next\)[^]*Transfer\(Held,false/)
  assert.match(motion,/StopMovementImmediately\(\)[^]*SetActorTransform\(SafePlayer,true\)/)
  assert.match(work,/Hit.GetComponent\(\)==Target[^]*Dist\(Hit.ImpactPoint,Touch\)/)
  for(const term of ['Hit.GetComponent()!=Surface','Hit.ImpactNormal.Z<.995','Box.GetExtent()',
    'GetBoundingBox()','SweepTestByChannel','OverlapBlockingTestByChannel','FQuat::Slerp']) assert.ok(geom.includes(term))
  assert.doesNotMatch(geom,/Role.Floor|GetActorBounds|GetAllActors/)
  assert.match(use,/Carry.Blocks\([^]*if \(!Carry.FreeHand\(Game\)\)/)
  assert.match(level,/Interrupted && Carry.Busy\(\)[^]*Carry.Cancel\(\)[^]*Carry.Advance[^]*if \(ClearPath\) SurveyPawn->AddMovementInput/)
  assert.match(clock,/InterruptClock\(\)\s*\{[^]*Carry.Cancel\(\);[^]*PendingSlot=nullptr;/)
  assert.match(read,/Item==Carry.HeldActor\(Game\)[^]*Memory.Witness/)
  assert.ok(tests.includes('!Rack.Transfer(Slot,false,false,true,false) && Rack.Held()==Slot'))
})

test('N01 小物换桌、持有重启和旧档复位用同一套编号，失败与门椅共同回滚',async()=>{
  const [store,checkpoint]=await Promise.all(['ManorCarrySave','ManorSurveyCheckpoint']
    .map(name=>text('Source/Pineveil/'+name+'.cpp')))
  assert.ok(store.includes('!Record.PlacementVersion) return Record.Placements.IsEmpty()'))
  for(const term of ['Record.Placements.Num()!=Items.Num()','Item->Id!=Row.Item','Item->Mesh!=Row.Mesh',
    'Used.Contains(Row.Slot)','Row.Take!=Item->Take','Full=Record.bHeld','Saved.Holding()',
    'GetRelativeTransform(Base->GetComponentTransform())','At=Item.Initial',
    'At=Row->Local*Supports.FindChecked(Base)->GetComponentTransform()','!Aligned(Pose,Row->Local*Player.GetActorTransform())'])
    assert.ok(store.includes(term),term)
  assert.match(store,/Before.Add\(Old\)[^]*SetActorTransform\(At\)[^]*Rest\(Item,Item.Base,At,&Ignore\)/)
  assert.match(checkpoint,/Carry.Store\([^]*!CompatibleHousehold\([^]*SaveGameToSlot/)
  assert.match(checkpoint,/Carry.BeginRegrip\([^]*Carry.Rollback\(Prior\)[^]*!Carry.Restore\([^]*!RestoreYard\([^]*Rollback\(\);[^]*Game=Saved;/)
  assert.doesNotMatch(store,/SpawnActor|\.Dish\(|Storage::Dining|SetActorHiddenInGame/)
})

test('N01 见闻只接受亲眼确认，柜内实物按稳定编号关联，临时招呼不消耗劳动',async()=>{
  const source=file=>text('Source/Pineveil/'+file)
  const [config,data,room,look,rule,action,save]=await Promise.all([
    text('Config/DefaultGame.ini'),text('../output/pdf/PV-01-N01-scene.json'),
    text('Content/Python/n01_interiors.json'),source('ManorSurveyNotice.cpp'),source('ManorRecollection.h'),
    source('ManorSurveyResident.cpp'),source('ManorSurveyCheckpoint.cpp')
  ])
  const id=config.match(/^ServiceItem=(\w+)/m)[1]
  const record=JSON.parse(data),layout=JSON.parse(room)
  const rows=layout.items.filter(([key])=>key===id)
  assert.equal(rows.length,1)
  const [,type,role,x,y,,z]=rows[0]
  assert.equal(role,'Dish')
  const item=record.items[id]
  assert.ok(item.mesh.endsWith('.'+type))
  assert.ok(record.contacts['pantry@'+[x,y,z].join(',')])
  const [sx,sy]=record.service.Store
  assert.ok(Math.hypot(item.centre[0]-sx,item.centre[1]-sy)<55)
  assert.ok(look.includes('Other ? HousemateRecall : ResidentRecall'))
  const accept=look.indexOf('Memory.Witness(')
  for(const guard of ['Range>600','Offset.X*Facing.X','LineTraceSingleByChannel','Hit.GetComponent()==Mesh','!HitsItem(Centre)'])
    assert.ok(look.indexOf(guard)>=0 && look.indexOf(guard)<accept,guard)
  assert.doesNotMatch(look,/TActorIterator|GetAllActors|SetActorLocation|SetActorTransform|FindPath/)
  assert.ok(rule.includes('!Visible || At<Witnessed') && rule.includes('At<QuietUntil'))
  assert.ok(action.includes('Listening) Contact=Routine::Count') && action.includes('if (Found) Contact=Routine::Store'))
  assert.ok(action.includes('Goal==Routine::Store ? SupplySite(Person)'))
  assert.doesNotMatch(action,/ErrandItem->|\.Random|FMath::Rand/)
  assert.ok(save.includes('Record->LastSeen=') && save.includes('ResidentRecall=Recall;'))
  assert.ok(save.indexOf('Recall.Valid(')<save.indexOf('Before.Add('))
})
test('N01 家庭一天按真实第二角色绑定，个人进度、视线和读档不借用首位居民',async()=>{
  const source=file=>text('Source/Pineveil/'+file)
  const [cfg,people,level,walk,look,save,shift,checks]=await Promise.all([
    text('Config/DefaultGame.ini'),text('Content/Python/household.json'),source('ManorSurvey.cpp'),
    source('ManorSurveyResident.cpp'),source('ManorSurveyNotice.cpp'),source('ManorSurveyCheckpoint.cpp'),
    source('ManorResidentShift.h'),text('Tests/ManorServiceChecks.h')])
  assert.equal(cfg.match(/^HousemateId=(\w+)/m)[1],JSON.parse(people).mother.asset)
  assert.ok(level.includes('Role.Resident') && level.includes('!BindHousemate(*A)'))
  const bind=walk.slice(0,walk.indexOf('Housemate=Person;'))
  for(const term of ['GetClass()->GetPathName()!=ClassPath','Actor.Tags[1]!=FName(*Key)',
    '!Mesh->GetSkeletalMeshAsset()','!Mesh->GetAnimInstance()','GetScaledCapsuleRadius()','GetScaledCapsuleHalfHeight()'])
    assert.ok(bind.includes(term),term)
  assert.doesNotMatch(walk,/SpawnActor|SetActorLocation|SetActorScale/)
  assert.equal(walk.match(/Routine::AdvanceGroup\(/g).length,1)
  assert.equal(walk.match(/SettleYard\(\)/g).length,1)
  assert.match(walk,/Other && HousemateRecall.Listening\(Now,[^]*CanCallResident\(\*Other\)/)
  assert.match(walk,/Other \? CheckStation\(\*Other,Seconds,OtherListening\) : INDEX_NONE/)
  assert.ok(walk.includes('WalkResident(*Other,Seconds,Second,OtherListening)'))
  assert.ok(walk.includes('Listening && (Other ? HousemateShift.Task : Game.Home.Task)'))
  assert.match(level,/Person=ResidentTarget\([^]*Person==Housemate.Get\(\) \? HousemateRecall : ResidentRecall;[^]*Memory.Call\(SurveyTime\(\),CanCallResident\(\*Person\)\)/)
  assert.match(look,/WashUser.Get\(\)==&Person[^]*HousemateShift.Task : Game.Home.Task[^]*DistSquared\([^]*Square\(180\.\)[^]*SurveySight\(Person,70\)/)
  assert.match(save,/Record->OtherAttendUntil=HousemateRecall.AttendUntil;[^]*Record->OtherQuietUntil=HousemateRecall.QuietUntil;/)
  assert.match(save,/SecondMemory.AttendUntil=Record->OtherAttendUntil;[^]*SecondMemory.QuietUntil=Record->OtherQuietUntil;[^]*!SecondMemory.Valid\(/)
  assert.match(save,/Record->bWatchingOther=Game.Watching && WatchTarget.Get\(\)==Companion;[^]*Record->bWatchingOther \? Companion : SurveyResident.Get\(\)/)
  assert.match(level,/Press\(EKeys::T\) && !Press\(EKeys::O\) && !Press\(EKeys::LeftMouseButton\)/)
  assert.ok(bind.includes('ClassPath.IsEmpty()') && bind.includes('Actor.Tags[1].IsNone()'))
  assert.match(walk,/HousemateShift,HousemateShift.Stop,HousemateShift.Rest,Second/)
  for(const term of ['Other ? Manor::SecondFit : Game.ResidentFit','Other ? HousemateShift.Resident : Game.Home.Resident',
    'Person.GetActorLocation()','Other ? HousemateDelay : NoticeDelay']) assert.ok(look.includes(term))
  const before=save.slice(0,save.indexOf('Game=Saved;'))
  for(const term of ['Record->OtherId==HousemateId','!Second.Read(','!SecondMemory.Valid(','!SupportedHere(Start)',
    'Record->PlayerSoiled','Record->ResidentSoiled','Second.ServedDay=Saved.Day','Record->OtherData.IsEmpty()'])
    assert.ok(before.includes(term),term)
  assert.match(save,/Game=Saved;[^]*HousemateShift=Second;[^]*HousemateRecall=SecondMemory;[^]*PlaceWalker\(\*Companion,HousemateBody/)
  assert.doesNotMatch(shift,/Portions|Drinks|SetMinute|Player\./)
  assert.ok(checks.includes('ResidentShift::Fields-1,Break') && checks.includes('Loaded.Resident.HandsSoiled'))
})
test('N01 跟看保留单人入口，双人点选不能穿透摇杆、误触或让受遮挡者露出',async()=>{
  const [level,actions,walk,wash,save,checks]=await Promise.all([
    'ManorSurvey.cpp','ManorSurveyActions.cpp','ManorSurveyResident.cpp','ManorSurveyWash.cpp',
    'ManorSurveyCheckpoint.cpp','../../Tests/ManorServiceChecks.h'
  ].map(file=>text('Source/Pineveil/'+file)))
  const pick=actions.split('::ResidentTarget(bool CanPick) const')[1].split('\n}')[0]
  assert.match(pick,/if \(Game.Watching\) return WatchTarget.Get\(\);\s*if \(HousemateId.IsNone\(\)\) return SurveyResident.Get\(\);/)
  assert.match(pick,/if \(!CanPick \|\| !PickSurvey\(Hit\)\) return nullptr;/)
  assert.match(level,/CanPick=Cursor && !OverStats && !OnStick && Stick.Size\(\)>80;\s*if \(Press\(EKeys::O\) && !\(Mouse && !OnStick\)\)/)
  assert.equal(level.match(/ResidentTarget\(CanPick\)/g).length,2)
  assert.match(level,/SurveyInteract\(Mouse\);\s*SurveyPose\(\);[^]*Press\(EKeys::F5\)\) SurveyCheckpoint\(false\)/)
  assert.match(wash,/Hide\(Private\);[^]*!HousemateVisible && Housemate.Get\(\)!=Private\) Hide\(Housemate.Get\(\)\)/)
  assert.doesNotMatch(wash,/SetActorHiddenInGame/)
  assert.match(walk,/!Game.Watching \|\| WatchTarget.Get\(\)==SurveyResident.Get\(\)/)
  assert.match(checks,/PeerRecall.Listening\(561,true\) && !Recall.Listening\(561,true\)/)
  assert.match(save,/focus=%s visible=%d otherId=%s otherFeet=/)
})

test('N01 身份缺失、版本不兼容时阻止覆盖，旧单人观察不会转给新住户',async()=>{
  const [load,walk,save,cfg]=await Promise.all(['Source/Pineveil/ManorSurvey.cpp',
    'Source/Pineveil/ManorSurveyResident.cpp','Source/Pineveil/ManorSurveyCheckpoint.cpp','Config/DefaultGame.ini'].map(text))
  const keys=['HousemateClass','HousemateBodyMesh','HousemateAnimClass']
  const entries=keys.map(k=>cfg.match(new RegExp('^'+k+'=(.+)$','m'))?.[1])
  assert.ok(entries.every(x=>!x) || entries.every(x=>x?.startsWith('/Game/') && !/\/(Developers|Preview)\//i.test(x)))
  for(const role of ['Housemate','Keeper']){
    assert.ok((load+walk).includes('SurveyCharacter('+(role==='Housemate'?'Actor':'*A')+',TEXT("'+role+'"))'))
    for(const suffix of ['Class','BodyMesh','AnimClass']){
      assert.ok(load.includes('TEXT("'+role+suffix+'")') && walk.includes('*(Role+TEXT("'+suffix+'"))'))
    }
  }
  assert.match(load,/if \(!Housemate.IsValid\(\)\)[^]*N01 missing configured Role.Resident[^]*return false;/)
  assert.match(walk,/!ProjectAsset\(BodyPath\) \|\| !ProjectAsset\(AnimationPath\)/)
  assert.match(walk,/GetSkeletalMeshAsset\(\)->GetPathName\(\)!=BodyPath[^]*GetAnimInstance\(\)->GetClass\(\)->GetPathName\(\)!=AnimationPath/)
  const guard=save.split('bool CompatibleHousehold(')[1].split('\n}')[0]
  assert.match(guard,/HouseholdVersion<WithFocus && \(Record->bWatchingOther[^]*OtherQuietUntil!=0/)
  assert.match(guard,/HouseholdVersion<2\)\s*return Record->OtherId.IsNone\(\) && Record->OtherData.IsEmpty\(\)/)
  assert.match(guard,/!HousemateId.IsNone\(\) && Record->OtherId==HousemateId/)
  assert.match(save,/DoesSaveGameExist\(Name,0\)[^]*!CompatibleHousehold\(Cast<UManorSurveySave>\(UGameplayStatics::LoadGameFromSlot\(Name,0\)\),HousemateId,Carry\)[^]*return;[^]*SaveGameToSlot\(Record,Name,0\)/)
  assert.match(save,/!CompatibleHousehold\(Record,HousemateId,Carry\)[^]*Game=Saved;[^]*Record->bWatchingOther \? Companion : SurveyResident.Get\(\)/)
})

test('N01 公卫从住宅分区绑定一对实体洁具，脱离占用与视线条件不结算',async()=>{
  const source=file=>text('Source/Pineveil/'+file)
  const [plan,fit,author,probe,access,residents,player,actions,save,checks]=await Promise.all([
    text('Content/Python/homestead_n01.json').then(JSON.parse),text('Content/Python/n01_interiors.json').then(JSON.parse),
    text('Content/Python/n01_fittings.py'),text('Content/Python/n01_check.py'),source('ManorSurveyWash.cpp'),
    source('ManorSurveyResident.cpp'),source('ManorSurvey.cpp'),source('ManorSurveyActions.cpp'),
    source('ManorSurveyCheckpoint.cpp'),text('Tests/ManorWashChecks.h')])
  const [id,label,x,y,u,v,type]=plan.zones.find(z=>z[0]===fit.sharedWashZone)
  assert.deepEqual([label,type],['公卫','wet'])
  const doors=plan.doors.filter(d=>d.at(-1)===label&&d[4])
  assert.equal(doors.length,1)
  const pair=plan.fixed.filter(([k,a,b,c,d])=>['wc','basin'].includes(k)&&a>=x&&b>=y&&c<=u&&d<=v)
  assert.deepEqual(pair.map(a=>a[0]).sort(),['basin','wc'])
  const radius=Number(player.match(/SetCapsuleSize\((\d+),/)[1])*10
  const service=await source('ManorService.h')
  const tolerance=Number(service.match(/double Reach=(\d+)/)[1])*10
  const [,clearance,body,stop,slack]=author.match(/offset = max\(depth\/2\+(\d+),reserved\+(\d+)\+(\d+)\+(\d+)\)/).map(Number)
  assert.deepEqual([body,stop],[radius,tolerance])
  const arms=await source('ManorContact.h')
  const spans=[...arms.matchAll(/ArmFit (?:AdultFit|SecondFit)\{([.\d]+)f\+([.\d]+)f,([.\d]+)f,/g)]
  assert.equal(spans.length,2)
  const shortest=Math.min(...spans.map(([,a,b,c])=>(Number(a)+Number(b)+Number(c))*10))
  const distance=(p,[,x,y,u,v])=>Math.hypot(Math.max(x-p[0],0,p[0]-u),Math.max(y-p[1],0,p[1]-v))
  for(const [kind,a,b,c,d] of pair){
    const wc=kind==='wc'
    const reserved=wc?c-263-a:d-233-b
    const depth=fit.axesCm[wc?'Water_closet':'Washstand'][5]*10
    const reach=Math.max(clearance+depth/2,reserved+radius+tolerance+slack)
    const [r,s]=wc?[c-263-reach,(b+d)/2]:[(a+c)/2,d-233-reach]
    assert.ok(Math.min(r-x,u-r,s-y,v-s)>radius+tolerance,id+' '+kind)
    for(const item of plan.fixed)assert.ok(distance([r,s],item)>radius+tolerance,kind+' '+item[0])
    assert.ok(reach-depth/2+tolerance<shortest,'out of reach '+kind)
  }
  assert.ok(author.includes('spot.attach_to_actor(owner') && probe.includes('"WC and washstand"'))
  assert.match(actions,/SelectWash\(\*Hit\)/)
  assert.match(player,/if \(UsingFixture && Dt>0\)\s*\{\s*UseWash\(\*SurveyPawn,Dt\)/)
  assert.match(access,/if \(Route.Exhausted\(\)\)[^]*HousemateWashBlocked : ResidentWashBlocked\)=true/)
  assert.ok(actions.includes('ResidentWashBlocked=HousemateWashBlocked=false')&&save.includes('ResidentWashBlocked=HousemateWashBlocked=false'))
  assert.ok(residents.includes('WashUser.Get()==&Person) return Routine::Count'))
  assert.ok(residents.includes('WashUser.Get()==&Person) return UseWash(Person,Seconds)'))
  const commit=access.indexOf('Visit.Advance(Body,N,0,Seconds*Manor::Session::MinutesPerSecond)')
  for(const term of ['Shut && !Inside(&Person)','Other!=&Person && Inside(Other)','!Walk->IsMovingOnGround()',
    'FVector::Dist2D(Here,Goal)>Manor::Service::Reach','Hit.GetComponent()!=Mesh',
    'LineTraceTestByChannel(From,Eye','Visit.OnSite=true','if (!Visit.InUse())'])
    assert.ok(access.indexOf(term)>=0 && access.indexOf(term)<commit,term)
  assert.ok(access.includes('!KeeperInput && N.HandsSoiled')&&save.includes('EndWash(false)'))
  assert.match(save,/Game=Saved;[^]*EndWash\(false\);[^]*PlaceWalker\(\*SurveyPawn/)
  for(const id of ['Player','Resident']){
    assert.ok(save.includes(`Record->${id}Soiled=Game.Home.${id}.HandsSoiled`))
    assert.ok(save.includes(`Saved.Home.${id}.HandsSoiled=Record->${id}Soiled`))
  }
  assert.doesNotMatch(access,/SetActorLocation|SetMinute\(|\.Bladder\s*=|\.Bowel\s*=|\.HandsSoiled\s*=/)
  assert.ok(checks.includes('Visit.Duration()-.1')&&checks.includes('Still.Feet.X==21'))
  const stage=await source('ManorStage.cpp')
  assert.ok(stage.includes('PrivateWashUser()!=SurveyResident.Get() && SurveySight(70)'))
  assert.ok(access.includes('!InSurvey() || !Visit.OnSite || !Visit.InUse() || Visit.AtSink()'))
  assert.ok(access.includes('Visitor!=SurveyPawn.Get()') && access.includes('Parts(Visitor,true)'))
  assert.ok(access.includes('Super::UpdateHiddenComponents(')&&access.includes('HiddenPrimitives.Add(Part->GetPrimitiveSceneId())'))
  const session=await source('ManorSession.h')
  assert.ok(session.includes('RinseMinutes=1;')&&session.includes('StationaryRinseSeconds=(328.-47.)/60.'))
  assert.ok(access.includes('Visit.RinseMinutes=Manor::Washroom::StationaryRinseSeconds*Manor::Session::MinutesPerSecond'))
  assert.ok(checks.includes('Guest.HandsSoiled && !Visit.Occupied() && Visit.Elapsed==0'))
})

test('N01 台盆前缘可达不等于能拧到旋钮，候选点随实际原件变换只供回读',async()=>{
  const [sample,fit,plan]=await Promise.all(['n01-wash-contacts.json','n01_interiors.json','homestead_n01.json']
    .map(file=>text('Content/Python/'+file).then(JSON.parse)))
  assert.equal(sample.space,'mesh_local_cm')
  assert.equal(sample.status,'candidate_requires_socket_and_collision_validation')
  assert.ok(sample.mesh.endsWith('/Washstand'))
  const [angle,x,y,z]=fit.axesCm.Washstand
  const [, ,x0,y0,x1,y1]=plan.zones.find(z=>z[0]===fit.sharedWashZone)
  const [,a,b,c,d]=plan.fixed.find(([name,i,j,k,l])=>name==='basin'&&i>=x0&&j>=y0&&k<=x1&&l<=y1)
  const turn=(180-angle)*Math.PI/180
  for(const [name,[u,v,w]] of Object.entries(sample.points)){
    const X=(a+c)/20+x+Math.cos(turn)*u-Math.sin(turn)*v
    const Y=(d-233)/10+y+Math.sin(turn)*u+Math.cos(turn)*v
    const range=Math.hypot(X-(a+c)/20,Y-(b-290)/10)
    const [expected,height]=name==='water'?[62.24,77.60]:[76.13,71.52]
    assert.ok(Math.abs(range-expected)<.05&&Math.abs(w-z-height)<.01,name+' '+range)
  }
  const report=await text('Content/Python/n01_check.py')
  assert.ok(report.includes('path != sample["mesh"]') && report.includes('part.get_world_transform()'))
  assert.ok(report.includes('wash_candidates(parent,wash[key])'))
})
