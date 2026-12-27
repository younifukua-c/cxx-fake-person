import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {stops} from '../src/core/room.js'
import {cupSource} from '../src/core/cup-sources.js'
import {handsBusy,heldCup,useWater,stepCups,handleWater,strokesLeft,waterBlock} from '../src/core/drinking.js'

function game(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const hero=w.player.person,mom=w.people.mom.person
  const use=(key,id)=>useWater(s,hero,key,id)
  const hall=at=>moveZone(w.player,'hall',at,0)
  const tick=n=>{for(let i=0;i<n;i++){advanceLife(s,w,.05);w.tick(.05)}}
  return {s,w,hero,mom,use,hall,tick,cups:s.life.drinking.cups}
}
const snapshot=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
test('拿第四只空杯后不自动接水，装满后中断或读档仍保留水，满水分不继续喝',()=>{
  const {s,w,hero,hall,tick}=game()
  hall(stops.mother)
  const stock=s.stock.water,results=[]
  const drink=()=>handleWater(s,w.player,'drink',null,r=>results.push(r))
  s.people.zhou.water=100
  assert.equal(drink(),'empty')
  assert.equal(heldCup(s,hero),undefined)
  s.people.zhou.water=60
  assert.equal(handleWater(s,w.player,'take','cup4',r=>results.push(r)),null)
  assert.equal(drink(),'busy')
  tick(70)
  assert.equal(heldCup(s,hero).id,'cup4')
  assert.equal(heldCup(s,hero).ml,0)
  assert.equal(s.stock.water,stock)
  assert.equal(hero.active,null)
  hall(cupSource('basin').at)
  assert.equal(handleWater(s,w.player,'fill','basin',r=>results.push(r)),null)
  tick(70)
  assert.equal(hero.active,null)
  assert.deepEqual(results.splice(0),[null,null])
  const save=snapshot(s,w),restored=restoreWorld(save)
  assert.equal(heldCup(save.estate,restored.player.person).ml,300)
  assert.equal(restored.player.person.active,null)
  assert.equal(drink(),null)
  assert.equal(hero.active.cupAction,'drink')
  assert.equal(drink(),'busy')
  w.player.stop()
  tick(10)
  assert.equal(s.people.zhou.water,60)
  assert.equal(heldCup(s,hero).ml,300)
  assert.deepEqual(results,[])
  assert.equal(drink(),null)
  tick(70)
  assert.deepEqual(results,[null])
  assert.equal(s.people.zhou.water,100)
  assert.equal(s.stock.water,stock-1)
  assert.equal(heldCup(s,hero).ml,0)
  s.people.zhou.water=99.99
  assert.equal(drink(),'empty')
  assert.equal(useWater(s,hero,'fill','basin'),null)
  assert.equal(drink(),'full')
  assert.equal(s.stock.water,stock-2)
})
test('可以改走去接水，未到位不结算，端菜和交接不被打断',()=>{
  const {s,w,hero,hall,tick}=game()
  const n=s.stock.water
  w.player.go(stops.mother)
  assert.equal(waterBlock(hero),null)
  const drink=()=>handleWater(s,w.player,'take','cup1',()=>assert.fail('unexpected pickup'))
  assert.equal(drink(),'busy')
  hall(stops.mother)
  for(const flag of ['serving','heatGear','transfer','holding','reserved','rising']){
    hero[flag]=true
    assert.ok(waterBlock(hero))
    assert.equal(drink(),'busy')
    hero[flag]=false
  }
  assert.equal(drink(),null)
  tick(6)
  w.player.stop()
  tick(80)
  assert.equal(s.stock.water,n)
  assert.equal(heldCup(s,hero),undefined)
  s.stock.water=0
  assert.equal(useWater(s,hero,'take','cup1'),null)
  hall(cupSource('basin').at)
  assert.equal(useWater(s,hero,'fill','basin'),'emptyStock')
})
test('井边才能打水，体力、每日取水量和隔天恢复',()=>{
  const {s,w,use}=game(),p=s.people.zhou
  const stock=s.stock.water
  assert.equal(use('pump'),'near')
  moveZone(w.player,'yard',sites.well.at,0)
  p.energy=1
  assert.equal(use('pump'),'tired')
  p.energy=10
  for(let i=0;i<3;i++)assert.equal(use('pump'),null)
  assert.equal(use('pump'),'dry')
  assert.equal(strokesLeft(s),0)
  assert.equal(s.stock.water,stock+3)
  assert.equal(p.energy,4)
  s.day++
  assert.equal(strokesLeft(s),3)
})
test('拿杯、接水、中断、吞咽分开结算，杯、碗占手',()=>{
  const {s,w,hero,use,hall,tick,cups}=game()
  const stock=s.stock.water
  s.people.zhou.water=20
  assert.ok(cups.every(c=>c.place==='kitchen'&&!c.dirty))
  assert.equal(use('take'),'near')
  hall(stops.mother)
  const done=[]
  const act=key=>handleWater(s,w.player,key,key==='fill'?'basin':null,r=>done.push(r))
  assert.equal(act('fill'),'empty')
  assert.equal(use('take'),null)
  hall(cupSource('basin').at)
  assert.equal(act('fill'),null)
  assert.equal(act('fill'),'busy')
  assert.ok(handsBusy(hero))
  tick(4)
  w.player.stop()
  tick(50)
  assert.deepEqual(done,[])
  assert.ok(handsBusy(hero))
  assert.equal(s.stock.water,stock)
  assert.equal(heldCup(s,hero).ml,0)
  assert.equal(use('drink'),'empty')
  assert.equal(act('fill'),null)
  tick(65)
  assert.deepEqual(done,[null])
  assert.equal(heldCup(s,hero).ml,300)
  assert.equal(use('fill'),'hands')
  assert.equal(s.stock.water,stock-1)
  assert.equal(act('drink'),null)
  assert.equal(s.people.zhou.water,20)
  tick(65)
  assert.deepEqual(done,[null,null])
  assert.equal(s.people.zhou.water,66)
  assert.equal(use('drink'),'empty')
  assert.equal(use('wash'),null)
  assert.ok(!handsBusy(hero))
  hero.holding=true
  assert.ok(handsBusy(hero))
  assert.equal(use('take'),'busy')
  hero.holding=false
  s.stock.water=0
  assert.equal(use('fill','basin'),'empty')
  assert.ok(!heldCup(s,hero))
})
test('餐桌暂放不扣心情，读档保留手中同一只杯及水量，老存档补杯架',()=>{
  const {s,w,hero,use,hall,tick,cups}=game()
  hall(stops.mother)
  assert.equal(use('take','cup1'),null)
  hall(cupSource('basin').at)
  assert.equal(use('fill','basin'),null)
  hall(stops.map)
  assert.equal(use('table'),null)
  tick(15)
  assert.equal(cups[0].place,'table')
  assert.ok(!cups[0].noticed)
  assert.equal(use('pick',cups[0].id),null)
  assert.equal(use('table'),null)
  assert.equal(use('pick',cups[0].id),null)
  const save=snapshot(s,w),again=restoreWorld(save)
  assert.equal(again.player.person.cupId,hero.cupId)
  assert.equal(heldCup(save.estate,again.player.person).ml,300)
  assert.ok(handsBusy(again.player.person))
  delete save.estate.life.drinking
  assert.equal(restoreWorld(save).player.person.cupId,null)
  assert.ok(save.estate.life.drinking.cups.every(c=>c.place==='kitchen'))
})
test('母亲要看见才扣心情，亲自捡起送回水槽洗净，回升少于扣减',()=>{
  const {s,w,hero,mom,use,hall,tick,cups}=game()
  const before=s.people.mom.mood
  hall(stops.mother)
  assert.equal(use('take','cup1'),null)
  hall(cupSource('basin').at)
  assert.equal(use('fill','basin'),null)
  hall([1020,674])
  assert.equal(use('floor'),null)
  const cup=cups[0]
  assert.equal(cup.place,'floor')
  hall([1250,709])
  moveZone(w.people.mom,'hall',[935,652],Math.PI)
  stepCups(s,w,w.all)
  assert.equal(s.people.mom.mood,before)
  assert.ok(!cup.noticed)
  mom.heading=mom.target=0
  stepCups(s,w,w.all)
  stepCups(s,w,w.all)
  assert.equal(s.people.mom.mood,before-4)
  assert.equal(cup.holder,null)
  for(let i=0;i<300&&!mom.cupId;i++)tick(1)
  assert.equal(cup.holder,mom.id)
  const saved=snapshot(s,w),restored=restoreWorld(saved)
  assert.equal(restored.people.mom.person.cupId,cup.id)
  for(let i=0;i<500;i++){advanceLife(saved.estate,restored,.05);restored.tick(.05)}
  assert.equal(saved.estate.life.drinking.cups[0].place,'kitchen')
  assert.equal(saved.estate.people.mom.mood,before-3)
  assert.ok(Math.hypot(mom.x-1067,mom.y-683)<86)
  assert.equal(use('pick',cup.id),'gone')
  for(let i=0;i<500&&mom.cupId;i++)tick(1)
  assert.equal(mom.cupId,null)
  assert.equal(cups[0].place,'kitchen')
  assert.equal(cups[0].dirty,false)
  assert.equal(cups[0].ml,0)
  assert.equal(s.people.mom.mood,before-3)
  assert.ok(!hero.cupId)
  assert.deepEqual(s.life.changes.filter(x=>x.reason.startsWith('cup')).map(x=>x.reason),['cupClean','cupMess'])
})
test('脚边的杯子落地变脏，自行捡回必须先洗，远程拾取无效',()=>{
  const {s,w,use,hall,cups}=game()
  hall(stops.mother)
  assert.equal(use('take','cup1'),null)
  hall(cupSource('basin').at)
  assert.equal(use('fill','basin'),null)
  hall([935,652])
  assert.equal(use('floor'),null)
  const c=cups[0]
  moveZone(w.player,'yard',sites.well.at,0)
  assert.equal(use('pick',c.id),'near')
  hall([935,652])
  assert.equal(use('pick',c.id),null)
  assert.equal(use('drink'),'dirty')
  hall(stops.mother)
  assert.equal(use('wash'),null)
  assert.equal(cups[0].place,'kitchen')
})
test('自己先捡走，母亲读档后恢复原日程，不凭空回心情',()=>{
  const {s,w,hero,mom,use,hall,tick}=game()
  hall(stops.mother)
  assert.equal(use('take'),null)
  hall([1020,674])
  moveZone(w.people.mom,'hall',[935,652],0)
  const before=s.people.mom.mood
  assert.equal(use('floor'),null)
  tick(1)
  assert.equal(mom.tidying,true)
  assert.equal(use('pick','cup1'),null)
  const saved=snapshot(s,w),restored=restoreWorld(saved)
  advanceLife(saved.estate,restored,.05)
  assert.equal(restored.people.mom.person.daily,false)
  assert.equal(saved.estate.people.mom.mood,before-4)
  assert.equal(restored.player.person.cupId,hero.cupId)
})
test('心情已触底，收杯不产生额外奖励',()=>{
  const {s,w,use,hall,tick}=game()
  s.people.mom.mood=1
  hall(stops.mother)
  assert.equal(use('take'),null)
  assert.equal(use('floor'),null)
  w.player.go([1030,670])
  tick(550)
  assert.equal(s.life.drinking.cups[0].place,'kitchen')
  assert.equal(s.people.mom.mood,0)
})
