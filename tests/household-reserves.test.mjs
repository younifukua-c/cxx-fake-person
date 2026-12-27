import {bedroomItems} from '../src/core/bedroom-layout.js'
import {nightPlan} from '../src/core/night-plan.js'
import test from 'node:test'
import {reservePlan} from './reserve-plan.mjs'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,decision,advance,dawn} from '../src/core/estate.js'
import {initLife,advanceLife,newMorning} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {build,assign,members} from '../src/core/provisions.js'
import {daysPerYear} from '../src/core/aging.js'
import {travel} from '../src/core/expeditions.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {finishChore} from '../src/core/yard-work.js'
import {useWater} from '../src/core/drinking.js'
import {prepare} from '../src/core/weather.js'

function home(seed=0,answer='refuse'){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  assert.ok(decision(s,answer))
  syncPeople(s,w)
  return {s,w}
}
function sleep(s,w){
  moveZone(w.player,'hall',bedroomItems.ownBed.at,0)
  const result=dawn(s,nightPlan(s,w.player.person))
  syncPeople(s,w)
  newMorning(s,w)
  return result
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)

test('三口之家与四人留宿按人领用，常年不劳作仍会断粮',()=>{
  for(const answer of ['refuse','admit']){
    const {s,w}=home(0,answer)
    const {food,water}=s.stock,count=answer==='admit'?4:3
    sleep(s,w)
    assert.deepEqual([food-s.stock.food,water-s.stock.water],[count,count])
    if(answer==='admit')continue
    while(!s.ending&&s.day<20){
      advance(s,1439-s.minute)
      sleep(s,w)
    }
    assert.equal(s.ending,'famine')
    assert.deepEqual([s.stock.food,s.stock.water],[0,0])
  }
})

test('早睡和整日活动基础消耗相同，远行只给同行者加体力和食水消耗',()=>{
  const run=(minute,outing)=>{
    const {s,w}=home()
    sleep(s,w)
    if(s.weather)assert.ok(prepare(s))
    if(outing)assert.ok(travel(s,'pine','chop',['dad'],'assist','steady'))
    advance(s,minute-s.minute)
    sleep(s,w)
    return s
  }
  const early=run(325),late=run(1439),away=run(1439,true)
  for(const id of members(early)){
    const p=late.people[id],q=away.people[id]
    close(p.full,early.people[id].full)
    close(p.water,early.people[id].water)
    close(p.full-q.full,id==='dad'?8:0)
    close(p.water-q.water,id==='dad'?12:0)
  }
  for(const s of [early,late,away])assert.deepEqual([s.stock.food,s.stock.water],[2,2])
})

test('只吃早餐或吃完三顿后存读档，夜间只吃自己的剩余份额，不再扣第二份',()=>{
  const {s,w}=home()
  sleep(s,w)
  if(s.weather)assert.ok(prepare(s))
  const food=s.stock.food,full=s.people.mom.full
  for(const [until,count] of [[610,1],[1300,3]]){
    while(s.minute<until){
      advance(s,.3)
      advanceLife(s,w,.2)
      w.tick(.2)
    }
    assert.equal(s.life.plan.meals.filter(m=>m.ate.includes('mom')).length,count)
    assert.equal(s.stock.food,food-2)
    const copy=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
    const world=restoreWorld(copy),back=copy.estate
    sleep(back,world)
    assert.equal(back.stock.food,food-3)
    for(const id of members(back))close(back.people[id].full,full)
  }
})

// The long run settles chores at their physical work sites without walking.
function workday(s,w){
  const plan=reservePlan(s),hero=w.player.person
  if(plan.getLogs){
    moveZone(w.player,'yard',sites.woodlot.at,0)
    assert.ok(finishChore(s,w,hero,'split',s.day))
  }
  if(plan.needWater){
    moveZone(w.player,'yard',sites.well.at,0)
    assert.equal(useWater(s,hero,'pump'),null)
  }
  if(s.day===1){
    assert.ok(build(s,'garden'))
    assert.ok(build(s,'well'))
  }
  // After the two starting kits are gone floodwater still costs six units.
  if(s.weather&&!prepare(s))assert.equal(s.weather.id,'flood')
  for(const id of members(s)){
    const job=plan.job(id)
    if(s.people[id].job!==job)assert.ok(assign(s,id,job))
  }
  advance(s,1439-s.minute)
  const result=sleep(s,w)
  assert.equal(result.lines.some(line=>line.missed),false,JSON.stringify([s.day-1,s.stock,result.lines]))
  assert.deepEqual(members(s),['zhou','dad','mom'],JSON.stringify([s.day,s.stock,s.ending,result.lines]))
}
test('十年拒客轮休，劈柴备灾和手摇补水，每年净余约一至三个月家庭食水',()=>{
  for(const seed of [0,3,51]){
    const {s,w}=home(seed)
    const age=w.people.dad.person.nature.exactAge
    for(let year=1;year<=10;year++){
      const {food,water}=s.stock
      for(let day=0;day<daysPerYear;day++)workday(s,w)
      const residents=members(s).length
      if(process.env.PINEVEIL_LEDGER==='1')console.log('reserve',seed,year,s.stock.food-food,s.stock.water-water)
      for(const surplus of [s.stock.food-food,s.stock.water-water]){
        const days=surplus/residents
        assert.ok(days>=30&&days<=92,JSON.stringify({seed,year,days}))
      }
      assert.equal(s.ending,'')
      close(w.people.dad.person.nature.exactAge,age+year)
    }
  }
})
