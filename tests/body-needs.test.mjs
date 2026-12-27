import {cupSource} from '../src/core/cup-sources.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,decision,dawn} from '../src/core/estate.js'
import {initLife,advanceLife,newMorning,hurry,catchUpLife} from '../src/core/daily-life.js'
import {travel} from '../src/core/expeditions.js'
import {toiletThreshold} from '../src/core/body-needs.js'
import {syncPeople,checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {useWater} from '../src/core/drinking.js'
import {feed} from '../src/core/provisions.js'
import {requestWash,queued} from '../src/core/washroom.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {startSleep,retiringMinute} from '../src/core/bedroom-life.js'
import {stops} from '../src/core/room.js'

function home(){
  const w=newHousehold(2),s=estate(w)
  initLife(s,w)
  decision(s,'refuse')
  syncPeople(s,w)
  return {s,w,p:w.player.person,stats:s.people[w.player.person.id]}
}
function tick(s,w,n=1){
  for(let i=0;i<n;i++){
    advance(s,s.day===1?.1/18:.15)
    advanceLife(s,w,.1)
    w.tick(.1)
  }
}
const save=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))

test('身体能累到需要坐下，休息不补觉，真正睡眠才降低困意',()=>{
  const {s,w,p,stats}=home()
  Object.assign(stats,{sleepiness:89,fatigue:100,energy:88})
  moveZone(w.player,'yard',[535,487],0)
  w.player.go([949,478])
  assert.equal(hurry(s,p),false)
  tick(s,w)
  assert.ok(p.recovery&&p.fatigue>.95&&p.drowsiness>.7)
  tick(s,w,166)
  assert.ok(!p.recovery&&stats.fatigue<68&&stats.sleepiness>=89)
  moveZone(w.player,'hall',bedroomItems.ownBed.at,0)
  assert.equal(startSleep(s,w,'ownBed'),undefined)
  advance(s,30)
  advanceLife(s,w,.1)
  assert.ok(stats.sleepiness<84&&stats.fatigue<58)
})

test('同一段路，耐力影响身体疲劳，不更改移动距离与既有精力消耗',()=>{
  function run(endurance){
    const {s,w,p,stats}=home()
    Object.assign(stats,{endurance,energy:65,fatigue:0,sleepiness:0})
    moveZone(w.player,'yard',[535,487],0)
    w.player.go([949,478])
    assert.ok(hurry(s,p))
    for(let i=0;i<40&&p.walking;i++)tick(s,w)
    assert.ok(!p.walking)
    const {energy,fatigue}=stats
    tick(s,w,50)
    return {pace:p.pace,energy,fatigue,rested:stats.energy-energy}
  }
  const fit=run(100),weak=run(0)
  assert.equal(fit.pace,weak.pace)
  assert.equal(fit.energy,weak.energy)
  assert.ok(fit.energy<65&&fit.rested>weak.rested&&weak.rested>0)
  assert.ok(fit.fatigue<weak.fatigue)
})

test('同样尿意下，忍耐低的家人自主如厕，玩家不会被抢走控制权',()=>{
  const {s,w,p,stats}=home()
  const {dad,mom}=s.people
  for(const q of [dad,mom])Object.assign(q,{bowel:8,bladder:42})
  dad.tolerance=100
  mom.tolerance=0
  Object.assign(stats,{bladder:100,bowel:100,cleanliness:0})
  moveZone(w.player,'yard',sites.barn.at,0)
  assert.ok(toiletThreshold(mom)<42&&toiletThreshold(dad)>42)
  tick(s,w,400)
  assert.ok(s.life.plan.hygiene.mom.toilet)
  assert.ok(mom.bladder<5&&mom.bowel>=8&&dad.bladder>=42)
  assert.ok(!s.life.plan.hygiene.dad&&!queued(s.life.plan,p.id)&&!p.private)
  assert.equal(stats.bladder,100)
  assert.equal(stats.bowel,100)
  assert.equal(stats.cleanliness,0)
  assert.ok(!w.people.mom.person.daily)
  assert.ok(!s.life.memories[p.id]?.some(entry=>entry.about==='mom'&&entry.text.includes('洗过手')))
})

test('低清洁度主动洗手，洗手不冲水，长时间如厕才缓解便意',()=>{
  const {s,w,p,stats}=home()
  Object.assign(s.people.mom,{cleanliness:0,bladder:4,bowel:3})
  tick(s,w,340)
  assert.ok(s.life.plan.hygiene.mom.wash&&!s.life.plan.hygiene.mom.toilet)
  assert.ok(s.people.mom.cleanliness>65)
  moveZone(w.player,'hall',sites.indoor.at,1)
  Object.assign(stats,{bowel:95,bladder:71,cleanliness:12})
  assert.ok(requestWash(s,p.id,true,'wash'))
  for(let i=0;i<65&&!p.private;i++)tick(s,w)
  assert.ok(p.private)
  tick(s,w,40)
  assert.ok(stats.bowel>=95&&stats.bladder>=71&&stats.cleanliness>75)
  assert.ok(requestWash(s,p.id,true))
  for(let i=0;i<65&&!p.private;i++)tick(s,w)
  assert.ok(s.life.plan.indoor.long)
  const data=save(s,w),restored=restoreWorld(data)
  tick(data.estate,restored,95)
  const after=data.estate.people[p.id]
  assert.ok(after.bladder<1&&after.bowel<1)
  assert.equal(data.estate.life.cues.filter(c=>c.type==='flush').length,1)
})

test('接水和喝水分开结算，进食和饮水压力延迟增长，旧存档补齐而不改已有值',()=>{
  const {s,w,p,stats}=home()
  moveZone(w.player,'hall',stops.mother,0)
  Object.assign(stats,{water:35,full:20,bladder:4,bowel:4,tolerance:0})
  assert.equal(useWater(s,p,'take','cup1'),null)
  moveZone(w.player,'hall',cupSource('basin').at,0)
  assert.equal(useWater(s,p,'fill','basin'),null)
  assert.equal(stats.liquidLoad,undefined)
  assert.equal(useWater(s,p,'drink'),null)
  assert.ok(feed(s,p.id,'food'))
  assert.equal(stats.bladder,4)
  assert.equal(stats.bowel,4)
  const data=save(s,w)
  delete data.estate.people.dad.bladder
  delete data.estate.people.dad.sleepiness
  const next=restoreWorld(data),state=data.estate
  const after=state.people[p.id]
  assert.equal(after.tolerance,0)
  assert.equal(after.liquidLoad,stats.liquidLoad)
  assert.equal(after.foodLoad,stats.foodLoad)
  assert.ok(Number.isFinite(state.people.dad.sleepiness)&&Number.isFinite(state.people.dad.bladder))
  advance(state,50)
  advanceLife(state,next,.1)
  assert.ok(after.bladder>20&&after.bowel>8)
  assert.ok(after.liquidLoad<stats.liquidLoad&&after.foodLoad<stats.foodLoad)
})

function daytimeBreak(){
  const {s,w}=home()
  s.day=2;s.minute=11*60+40
  newMorning(s,w)
  s.life.plan.meals=[]
  s.life.plan.washed.push('dad','mom')
  // 直接跳到午前的空闲时段，早班扫地已完成，清洁工具已归位。
  s.life.housekeeping={day:s.day,finished:[0],tools:{}}
  return {s,w}
}

test('白天打盹与歇脚使用专属椅子，睡意影响就寝，值守与休息跨夜不同',()=>{
  const {s,w}=daytimeBreak()
  const {dad,mom}=s.people
  const father=w.people.dad.person,mother=w.people.mom.person
  const previous=retiringMinute(s,father)
  dad.energy=24
  assert.equal(retiringMinute(s,father),previous)
  Object.assign(dad,{sleepiness:95,fatigue:5,energy:90})
  Object.assign(mom,{sleepiness:3,fatigue:82})
  assert.ok(retiringMinute(s,father)<previous)
  tick(s,w,250)
  assert.ok(father.seat&&father.dailyTarget==='doze'&&dad.sleepiness<95)
  assert.ok(mother.seat&&mother.dailyTarget==='rest-legs'&&mom.fatigue<62&&mom.sleepiness>3)
  assert.notEqual(father.seat,mother.seat)
  dad.sleepiness=mom.sleepiness=80
  dad.job='watch'
  mom.job='rest'
  dawn(s)
  newMorning(s,w)
  assert.ok(dad.sleepiness>90&&mom.sleepiness<20)
})

test('首夜约见途中即使内急也不改道，不提前写入见闻',()=>{
  const w=newHousehold(0),s=estate(w),guest=w.people.gu.person
  initLife(s,w)
  guest.memory.state.asked.add('sign')
  assert.ok(w.admit()&&decision(s,'admit'))
  s.life.gate=false
  for(let i=0;i<800&&(guest.zone!=='hall'||guest.arriving||guest.daily||guest.walking);i++)tick(s,w)
  moveZone(w.player,'yard',sites.barn.at,0)
  let arrived=false
  const clues=[...guest.memory.state.clues]
  assert.ok(w.meetAt('barn',()=>{arrived=true},assert.fail))
  Object.assign(s.people.gu,{bladder:100,bowel:100,cleanliness:0})
  for(let i=0;i<850&&!arrived;i++)tick(s,w)
  assert.ok(arrived&&!queued(s.life.plan,guest.id)&&!s.life.plan.hygiene?.gu)
  assert.equal(s.people.gu.bladder,100)
  assert.equal(s.people.gu.bowel,100)
  assert.deepEqual([...guest.memory.state.clues],clues)
})

test('手中持物耗到精力底线后能够歇过来，持物不会凭空消失',()=>{
  const {s,w,p,stats}=home()
  p.holding=true
  Object.assign(stats,{energy:1,fatigue:99})
  tick(s,w,20)
  assert.equal(p.recovery.weight,1)
  tick(s,w,200)
  assert.ok(!p.recovery&&stats.energy>=15&&stats.fatigue<65)
  assert.equal(p.holding,true)
})

test('天刚亮去卫生间不算补觉，在睡的家人照常恢复',()=>{
  const {s,w,p,stats}=home()
  s.day=2;s.minute=325
  newMorning(s,w)
  moveZone(w.player,'hall',sites.indoor.at,1)
  Object.assign(stats,{bowel:95,bladder:71,sleepiness:51})
  s.people.mom.sleepiness=51
  assert.ok(requestWash(s,p.id,true))
  tick(s,w,50)
  assert.ok(p.private&&s.minute<s.life.plan.wake[p.id])
  assert.ok(w.people.mom.person.private&&s.minute<s.life.plan.wake.mom)
  assert.ok(stats.sleepiness>51&&s.people.mom.sleepiness<51)
})

test('读档后延续已开始的打盹和歇脚，直到各自恢复',()=>{
  const {s,w}=daytimeBreak()
  Object.assign(s.people.dad,{sleepiness:92,fatigue:5})
  Object.assign(s.people.mom,{sleepiness:3,fatigue:82})
  tick(s,w,250)
  const data=save(s,w),restored=restoreWorld(data),next=data.estate
  const {dad,mom}=next.people
  const {sleepiness}=dad,{fatigue}=mom
  assert.ok(sleepiness<91&&sleepiness>80&&fatigue<76&&fatigue>39)
  tick(next,restored,40)
  assert.equal(restored.people.dad.person.dailyTarget,'doze')
  assert.equal(restored.people.mom.person.dailyTarget,'rest-legs')
  assert.ok(dad.sleepiness<sleepiness&&mom.fatigue<fatigue)
  tick(next,restored,350)
  assert.notEqual(restored.people.dad.person.dailyTarget,'doze')
  assert.notEqual(restored.people.mom.person.dailyTarget,'rest-legs')
})

test('同伴外出时照常消化和犯困，不在家中自动如厕或重复计时',()=>{
  const {s,w,p}=home()
  s.day=2;s.minute=700
  newMorning(s,w)
  const crew=[p.id,'dad'],start=s.minute
  for(const id of crew)Object.assign(s.people[id],{sleepiness:30,bladder:22,bowel:15,liquidLoad:10,foodLoad:12})
  const trip=travel(s,'pine','chop',crew,'assist','steady')
  assert.ok(trip)
  catchUpLife(s,w,start,trip)
  for(const id of crew){
    const stats=s.people[id]
    assert.ok(Math.abs(stats.sleepiness-30-.072*(s.minute-start))<.001)
    assert.ok(stats.bladder>22&&stats.bowel>15&&stats.liquidLoad<10&&stats.foodLoad<12)
    assert.ok(!s.life.plan.hygiene?.[id]&&!queued(s.life.plan,id))
  }
})
