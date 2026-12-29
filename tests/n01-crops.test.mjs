// Lightweight contracts only. The runtime transactions run in native-ecology.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gardenFit} from '../tools/n01-garden-fit.mjs'

const read=path=>readFileSync(new URL('../Unreal/'+path,import.meta.url),'utf8')
const src=name=>read('Source/Pineveil/Manor'+name)
const cfg=name=>read('Content/Python/n01_'+name)
const rule=src('Crops.cpp'), bind=src('CropBind.cpp'), contact=src('CropContact.cpp')
const station=src('CropStation.cpp'), save=src('SurveyCheckpoint.cpp')
const has=(file,...items)=>items.forEach(item=>assert.ok(file.includes(item),item))

test('手部目标和承载同源，放回追踪当前托架，装水意图不提前增重',()=>{
  const sample=contact.slice(contact.indexOf('FManorCropStation::HandContact('),contact.indexOf('bool FManorCropStation::Touch('))
  has(sample,'Holder.Get()!=&Body','!Work.Before.Matches(Held)','What->Grip.Loaded(Stock.Tools[Item.Index].Water)',
    'Out.Hand=What->Hand','!Carry) Out.TargetWorld=Part->GetSocketTransform','Intent.Item.Matches(Held)',
    'Tools[Item.Index].Rest.IsValid()','Out.GripLocal*ReturnPose(*What,Item)')
  assert.doesNotMatch(sample,/\.Draw\(|Finish\(|Hand_R|SetWorldTransform|Work\.Cancel\(/)
  has(contact,'Tools[Item.Index].RestPose()','Returning ? ReturnPose(*What,Action.Item)')
  has(station,'HandContact(*Holder.Get(),Game)','Align(Contact->GripLocal,Holder->GetSocketTransform(Contact->Hand))')
  has(src('Inspector.cpp'),'Crops.HandContact(*Mesh,Game)','Contact->LoadKg()')
})

test('N01 量尺不生成库存，场景按登记的组合件、稳定组件和实际握点接入',()=>{
  const site=JSON.parse(cfg('yard.json')),level=cfg('level.py')
  if (site.cropKit) assert.match(site.cropKit.prefab,/^\/Game\/Pineveil\//)
  has(level,'if not kit:\n        return None','load_blueprint_class(path)','surfaces(plan)["garden"]')
  has(cfg('check.py'),'if a.actor_has_tag("Role.Crops")','owner.get_class().get_path_name()==expected')
  const fit=gardenFit()
  assert.equal(+src('Crops.h').match(/MaxBeds=(\d+)/)[1],fit.plotCentres.length)
  assert.deepEqual(fit.matureVine.sockets.map(s=>s.ripeIndex),[1,0,2])
  assert.equal(fit.can.units,'source')
  has(bind,'Declared!=Consumed','!OnGardenSoil(*M)','Body.GetSocketByName(Hand)','GetComponentScale().Equals(FVector::OneVector',
    'T.Fruit[I].Bind','Measure(*Can,6)','GetFName().LexicalLess','M->GetName()','M->ComponentTags')
  assert.doesNotMatch(bind+station+contact,/SpawnActor|BasicShapes|SetWorldScale|GetAllActors/)
  has(src('Survey.cpp'),'Plantings.Num()==1','Invalid->SetActorEnableCollision(false)')
})

test('N01 单粒质量、握距和最大握力可用小数，壶水和畦用量限定为完整毫升',()=>{
  has(bind,'FDefaultValueHelper::ParseFloat(S,Value)','FMath::IsFinite(Value) && Value>0',
    'GripMeasure(*M,1)/1000.f','GripMeasure(*M,3)','GripMeasure(*M,4)/10.f',
    'FString::FromInt(N)!=S','FullDose=Measure(*M,1)','Capacity=Measure(*Can,6)')
})

test('N01 收取必须用同一只手、同一日、同一接触实例，重按、失焦或离开取消',()=>{
  const input=src('Survey.cpp'), action=src('SurveyActions.cpp')
  has(action,'Crops.Owns(Hit)','Crops.Select(Target,*SurveyPawn','!Held && Game.Holding()')
  has(input,'Press(EKeys::LeftMouseButton)) { Pen.Work.Cancel(); Crops.Cancel(); }',
    '!Cursor || OverStats || OnStick','else Crops.Hold(')
  has(contact,'Point.Contact(Player,Game)','Work.Due(Game) && !Intact()','Game.PlayerFit.Test(',
    'Point.Select(Player,*M,Hit.ImpactPoint)','T={Lot.Rank(J)<Lot.Picked ? Use::Lift : Use::Pick')
  has(src('WorkPoint.h'),'!AtControl(Eye)','!AtControl(Shoulder)','Hit.GetComponent()==Target')
  has(rule,'!Before.Matches(S.FieldHand)','S.Day!=Day','!Stock.Can(Target,S,Yard)',
    'I==T.Item.Index','Lot.Rank(T.Item.Slot)==Lot.Picked','Plot.Root.Growth==100')
  assert.doesNotMatch(rule+contact,/HarvestMargin|[.]Grain\b|[.]Portions\b|[.]Drinks\b/)
})

test('N01 实例水壶取自实际相连的蓄水池，覆土后只按同一时钟生长',()=>{
  has(bind,'Pen.Cistern','GardenOutlet','TEXT("Inlet")','TEXT("Outlet")')
  has(contact,'Action.Use==Use::Fill && !Connected()','Water+=Can.Draw(Yard,Game,What->Grip)','Hit.GetComponent()==Point.Selected.Get()')
  has(rule,'const int Transfer=Jar.Draw(Yard,S,T.Tare)','Yard.Cistern-=Transfer/1000.',
    'Ecology::Irrigate(Plots[T.Bed].Root,Tools[I].Water,Plots[T.Bed].FullDose)',
    'if (!Plot.Covered) continue','Local.Rain*=Plot.Exposure')
  has(src('Slots.cpp'),'InSurvey() ? Crops.Active() : nullptr')
  has(src('Ecology.cpp'),'if (Garden) Garden->Grow(BedAir);','Millilitres-=Pour')
  has(src('Ground.cpp'),'Query.AddIgnoredComponent(&Soil)')
})

test('N01 可选菜畦载荷先校验再替换，无旧档赠种、保存意图或回放点击',()=>{
  has(save,'Crops.Store(Game','Saved.Holding() && (Record->bHeld || Saved.Home.Helping)')
  const order=['Crops.Read(','!RestoreYard(Saved','Game=Saved;','Crops.Restore(WithCrops','Crops.Update(']
  for (let i=0;i<order.length;i++) assert.ok(save.indexOf(order[i])>(i?save.indexOf(order[i-1]):-1))
  has(station,'if (Id.IsEmpty()) return Values.IsEmpty();','Id!=Layout','Enabled=Present;')
  has(src('CropSave.cpp'),'Count!=Fields()','if (!Next.Valid(Grip)) return false','++Active[Lot.Bed]!=1')
  assert.doesNotMatch(save+src('SurveySave.h'),/FieldWork|FieldTarget|Crops.Hold\(|Crops.Select\(/)
  has(read('Tests/ManorEcologyRules.cpp'),'if (int Line=CropChecks()) return Line;')
  has(read('Tests/ManorCropChecks.h'),'Large.Draw(Yard,S,Empty)==1001','Copy=Unused','!Copy.Finish(Ripe',
    'Patch.Living(0)<0','Work.Target.Use==A::None')
})

test('N01 取水上限同时扣除空壶和现有水重，体力变化按提交时重验，原托架随实体移动',()=>{
  has(src('Contact.h'),'Test(Empty.Loaded(Load),0,Day,Fatigue)','if (Fits(Upper)) return Upper;')
  has(rule,'const int Total=Water+(Space<Available ? Space : Available)',
    'S.PlayerFit.PayloadGrams(Empty,Total,S.Day,S.Home.Player.Fatigue)','Held>Water ? Held-Water : 0',
    'Tools[H.Index].Draw(Yard,S,T.Tare)>0')
  assert.equal(rule.match(/Yard\.Cistern-=/g)?.length,1)
  has(bind,'T.Can.Home.GetRelativeTransform(M->GetComponentTransform())')
  has(contact,'T={Use::Fill,H,-1,Held->Grip}','Point.Selected.Get()!=Tools[Action.Item.Index].Rest.Get()',
    'Access!=Manor::Access::NoGrip','Current.Z<GripAt.Z','Clear(Shoulder,GripAt)')
  has(station,'SetWorldTransform(Tools[I].RestPose())')
  has(read('Tests/ManorCropChecks.h'),'Tired<Fresh','151+Tired','Jar.Water==150+Tired','!Garden.Finish(Fill')
})
