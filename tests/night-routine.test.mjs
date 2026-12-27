import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,dawn,decision,advance} from '../src/core/estate.js'
import {initLife,newMorning,advanceLife} from '../src/core/daily-life.js'
import {syncPeople,checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {startSleep,bedroomState} from '../src/core/bedroom-life.js'
import {nightPlan} from '../src/core/night-plan.js'
import {roomAt} from '../src/core/night-schedule.js'
import {assign,jobIssue} from '../src/core/provisions.js'
import {nightPlan as page} from '../src/ui/reports.js'
import {nightSummary} from '../src/ui/night-routine.js'

const bed=bedroomItems.ownBed.at
function home(zone='hall',at=bed){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  decision(s,'refuse')
  syncPeople(s,w)
  const p=w.player.person,hero=s.people[p.id]
  moveZone(w.player,zone,at,1)
  Object.assign(hero,{energy:34,full:59,water:59,sleepiness:84})
  return {s,w,p,hero}
}
const save=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
function morning(s,w,order){
  const result=dawn(s,order)
  syncPeople(s,w)
  newMorning(s,w)
  return result.routine
}
for(const [label,zone,at] of [['井边','yard',sites.well.at],['厨房','hall',[766,235]],['床边','hall',bed]]){
  test(label+'没有确认进食和睡觉，清晨位置、朝向和空腹状态不被改写',()=>{
    const {s,w,p,hero}=home(zone,at)
    const place=[p.zone,p.x,p.y,p.heading]
    const slot=morning(s,w)
    assert.deepEqual([p.zone,p.x,p.y,p.heading],place)
    assert.deepEqual([slot.ate,slot.drank,slot.minutes,hero.energy],[0,false,0,34])
    assert.ok(hero.sleepiness>=84&&hero.full<59&&hero.water<59)
    const saved=save(s,w),player=restoreWorld(saved).player.person
    assert.deepEqual([player.zone,player.x,player.y],place.slice(0,3))
    assert.deepEqual(saved.estate.cases[0].routine,slot)
  })
}
test('不在床边不能替自己安排吃喝和睡眠，返回和读档不执行预览',()=>{
  const {s,w,p}=home('yard',sites.well.at)
  assert.equal(nightPlan(s,p).sleep,false)
  moveZone(w.player,'hall',bed,1)
  const saved=save(s,w)
  for(const sleep of [false,true]){
    const plan=nightPlan(s,p,{sleep})
    assert.match(page(s,plan),/data-night-choices/)
    assert.deepEqual(save(s,w),saved)
    assert.equal(restoreWorld(structuredClone(saved)).player.person.bed,undefined)
  }
  const old=nightPlan(s,p)
  advance(s,1)
  assert.equal(dawn(s,old),undefined)
  assert.equal(s.day,1)
})
test('只吃了早饭，余下两份只有确认才吃，喝水和睡眠可以单独取消',()=>{
  for(const food of [false,true]){
    const {s,w,p,hero}=home()
    s.life.plan.portions=['zhou']
    s.life.plan.meals[0].ate.push('zhou')
    const order=nightPlan(s,p,{food,water:!food,sleep:false})
    const slot=morning(s,w,order)
    assert.deepEqual([slot.ate,slot.drank,slot.minutes],[food?2:0,!food,0])
    assert.equal(hero.full,17+(food?28:0))
    assert.equal(hero.energy,34)
    assert.equal(dawn(s,order),undefined)
    assert.equal(s.day,2)
    assert.match(nightSummary(slot),/data-night-report/)
  }
})
test('晚班结束才睡，已躺下不能打水和吃夜餐，隔离或值夜无睡眠加成',()=>{
  for(const inBed of [false,true]){
    const {s,w,p,hero}=home()
    s.land.push('well')
    assert.ok(assign(s,'zhou','pump'))
    assert.ok(assign(s,'dad','watch'))
    assert.ok(assign(s,'mom','isolate'))
    advance(s,1439-s.minute)
    if(inBed)assert.equal(startSleep(s,w,'ownBed'),undefined)
    const r=morning(s,w,nightPlan(s,p))
    assert.equal(s.lastNight.records.dad.minutes,0)
    assert.equal(s.lastNight.records.mom.minutes,0)
    if(inBed){
      assert.deepEqual([r.ate,r.drank,r.minutes,r.missed],[0,false,326,true])
      assert.equal(s.cases[0].lines.some(l=>l.amount?.water),false)
      assert.ok(hero.energy>34)
    }else{
      assert.deepEqual([r.start,r.finish,r.mealAt,r.bedAt,r.minutes],[1439,1559,1559,1574,191])
      assert.deepEqual([60,120,190].map(t=>roomAt(r,t,'well')),['well','kitchen','bed'])
      assert.ok(hero.energy>34&&hero.energy<68)
    }
  }
})
test('入冬暂停种植，不扣灌溉水不产粮，春季可重新排班',()=>{
  const {s,w,p}=home()
  s.land.push('garden')
  assert.ok(assign(s,'zhou','grow'))
  s.day=62
  assert.equal(jobIssue(s,'zhou','grow'),'winter')
  const water=s.stock.water
  for(const person of Object.values(s.people))person.rations=false
  const r=morning(s,w,nightPlan(s,p))
  assert.equal(r.missed,true)
  assert.equal(r.finish,r.start)
  assert.equal(s.stock.water,water)
  assert.ok(s.cases[0].lines.every(line=>!line.amount?.food))
  s.day=152
  assert.equal(jobIssue(s,'zhou','grow'),'')
})
test('做饭人尚未起床，第一分钟不把整顿早饭永久跳过',()=>{
  const {s,w}=home()
  s.day=2;s.minute=325
  newMorning(s,w)
  const meal=s.life.plan.meals[0]
  const mom=w.people.mom.person
  s.minute=meal.start
  s.life.plan.wake.mom=s.minute+1
  mom.bed={id:'familyBed',offset:0,at:1439,wakeDay:s.day}
  bedroomState(s.life).sleepers.mom=mom.bed
  advanceLife(s,w,.1)
  assert.ok(!meal.done)
})
