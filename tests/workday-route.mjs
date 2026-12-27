// Launch with node tests/workday-route.mjs [seed]. In-memory core replay,
// not a browser, real-time benchmark, or ten-year continuous playthrough.
import assert from 'node:assert/strict'
import {requestWash,tableSeat,takeMeal} from '../src/core/daily-life.js'
import {handleWater,heldCup,cupSize} from '../src/core/drinking.js'
import {cupSource,shelfStand} from '../src/core/cup-sources.js'
import {startSleep} from '../src/core/bedroom-life.js'
import {sleepToNight} from '../src/core/bedtime-skip.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {herd,animal} from '../src/core/animal-needs.js'
import {feedStatus} from '../src/core/livestock.js'
import {sites} from '../src/core/grounds.js'
import {stops,facing} from '../src/core/room.js'
import {build,jobIssue,assign} from '../src/core/provisions.js'
import {forecast,hazards} from '../src/core/weather.js'
import {climate,lightFire} from '../src/core/temperature.js'
import {gardenState} from '../src/core/garden.js'
import {walkedHousehold} from './reserve-walk.mjs'
import {errands,feed} from './reserve-route.mjs'

function useToilet(r){
  const {s,p,w}=r
  const before=s.people.zhou.bladder
  const last=s.life.plan.hygiene?.zhou?.toilet
  w.player.stop()
  assert.ok(requestWash(s,p.id,true,'toilet'))
  r.waitFor(()=>s.life.plan.hygiene?.zhou?.toilet!==last,'toilet')
  assert.ok(!p.private&&before>s.people.zhou.bladder)
  assert.equal(s.people.zhou.bladder,0)
  r.waitFor(()=>!p.walking,'leave washroom')
}

function refill(r){
  const cups=r.s.life.drinking.cups
  const slot=cups.findIndex(c=>c.place==='kitchen')
  assert.ok(slot>=0)
  r.walkTo(shelfStand(slot),'cup')
  r.water('take',cups[slot].id)
  r.walkTo(cupSource('basin').stand,'tap')
  const stock=r.s.stock.water
  r.water('fill','basin')
  assert.equal(r.s.stock.water,stock-1)
  r.reload()
  assert.equal(r.s.stock.water,stock-1)
  assert.equal(heldCup(r.s,r.p).ml,cupSize)
  assert.equal(heldCup(r.s,r.p).id,cups[slot].id)
  const before=r.s.people.zhou.water
  r.water('drink')
  assert.ok(r.s.people.zhou.water>before)
  assert.equal(heldCup(r.s,r.p).ml,0)
  r.water('wash')
  assert.equal(heldCup(r.s,r.p),undefined)
}

function pump(r){
  r.walkTo(sites.well.at,'well')
  const before=r.s.stock.water
  // Discard the in-flight callback by loading before the last stroke.
  assert.equal(handleWater(r.s,r.w.player,'pump',null,()=>assert.fail('cancelled pump')),null)
  for(let i=0;i<8;i++)r.tick()
  assert.ok(r.p.active)
  r.reload()
  assert.ok(!r.p.active)
  for(let i=0;i<32;i++)r.tick()
  assert.equal(r.s.stock.water,before)
  r.water('pump')
  assert.equal(r.s.stock.water,before+1)
}

function eat(r,index){
  const {s,p,w}=r,meal=s.life.plan.meals[index]
  const chair=tableSeat(s,p),before=s.people.zhou.full
  assert.ok(w.player.takeSeat(chair,()=>{
    const stock=s.stock.food
    assert.ok(takeMeal(s,w,p,meal),meal.name)
    assert.equal(s.stock.food,stock-Number(index===0))
    assert.notEqual(w.player.perform('eat',14,null,chair),false)
  }))
  r.waitFor(()=>meal.ate.includes(p.id)&&!p.active,meal.name)
  assert.ok(s.people.zhou.full>before)
}

function workday(r,busy){
  const start=r.elapsed
  const rows=[]
  const step=(action,fn)=>{
    const at=r.elapsed,from=r.s.minute
    fn()
    const row=[action,Math.floor(from),Math.floor(r.s.minute),+(r.elapsed-at).toFixed(1)]
    rows.push(row)
    if(process.env.TRACE)console.log(...row)
  }
  const wait=minute=>step('wait',()=>r.waitFor(()=>r.s.minute>=minute,'clock',500))
  const meal=index=>{
    if(!r.s.life.plan.meals[index].ready)step('approach',()=>r.walkTo(stops.map,'near table'))
    step('wait',()=>r.waitFor(()=>r.s.life.plan.meals[index].ready,'meal '+index,400))
    step('eat',()=>eat(r,index))
  }
  const day=r.s.day
  step('toilet',()=>useToilet(r))
  step('drink',()=>refill(r))
  // Leave the sink clear while the household prepares breakfast.
  step('yard',()=>r.through('yard'))
  step('pump',()=>pump(r))
  step('hall',()=>r.through('hall'))
  meal(0)
  step('yard',()=>r.through('yard'))
  step('split',()=>r.chore('split',busy))
  if(busy)step('draw',()=>r.chore('draw'))
  step('hall',()=>r.through('hall',busy))
  if(busy){
    const {water,wood}=r.s.stock
    step('boil',()=>r.chore('boil'))
    assert.equal(r.s.stock.wood,wood-1)
    assert.equal(r.s.stock.water,water+3)
  }
  meal(1)
  step('toilet',()=>useToilet(r))
  if(busy){
    step('yard',()=>r.through('yard'))
    step('feed',()=>feed(r))
    step('hall',()=>r.through('hall'))
  }else step('rest',()=>{
    r.walkTo(bedroomItems.ownBed.at,'ownBed')
    assert.equal(startSleep(r.s,r.w,'ownBed'),undefined)
    r.waitFor(()=>!r.p.bed,'nap')
  })
  meal(2)
  step('duty',()=>r.schedule({job:()=> 'rest'}))
  wait(1200)
  const b=r.s.people.zhou
  const before={energy:b.energy,sleepiness:b.sleepiness}
  step('bed',()=>{
    assert.equal(startSleep(r.s,r.w,'ownBed'),undefined)
    assert.ok(sleepToNight(r.s,r.w))
    assert.ok(r.p.bed)
  })
  const result=r.overnight()
  assert.equal(r.s.day,day+1)
  assert.ok(result.lines.every(row=>!row.amount))
  for(const record of Object.values(r.s.lastNight.records)){
    assert.equal(record.job,'rest')
    assert.equal(record.start,record.finish)
  }
  assert.equal(result.routine.job,'rest')
  assert.equal(result.routine.ate,0)
  assert.equal(result.routine.drank,false)
  assert.ok(result.routine.minutes>0&&b.sleepiness<before.sleepiness)
  assert.ok(!r.p.bed&&r.p.zone==='hall')
  const waiting=rows.filter(row=>row[0]==='wait').reduce((sum,row)=>sum+row[3],0)
  const total=r.elapsed-start,bedtime=rows.at(-1)[1]
  return {day,busy,seconds:+total.toFixed(1),waiting:+waiting.toFixed(1),active:+(total-waiting).toFixed(1),
    bedtime,nightMinutes:1440+r.s.minute-bedtime,sleepiness:[Math.round(before.sleepiness),Math.round(b.sleepiness)],
    energy:[before.energy,b.energy],stock:{...r.s.stock},rows}
}

function winter(seed){
  // This is a separate cold front with fresh starting inventory. It is
  // deliberately not reported as having survived October and November.
  const day=Array.from({length:31},(_,i)=>i+62).find(day=>forecast({seed,day})?.id==='frost')
  assert.ok(day)
  const r=walkedHousehold(seed,day-1)
  r.schedule({job:()=> 'rest'})
  r.overnight()
  const {s}=r
  assert.equal(s.life.season,'winter')
  assert.equal(s.weather.id,'frost')
  const outside=climate(s).yard
  assert.ok(outside<0)
  const start=r.elapsed
  const bed=gardenState(s).beds[2],prior=bed.growth
  const wood=s.stock.wood
  const stock=feedStatus(s.life,s.day).stock
  r.walkTo(stops.stove,'stove')
  r.p.target=facing.stove
  assert.notEqual(r.w.player.perform('warm',.88,()=>assert.ok(lightFire(s,true))),false)
  r.waitFor(()=>s.life.fire,'light hearth')
  assert.equal(s.stock.wood,wood-1)
  r.through('yard')
  feed(r)
  r.water('pump')
  r.chore('split')
  r.through('hall')
  assert.equal(s.stock.wood,wood-1+3)
  assert.ok(build(s,'garden'))
  const logs=s.stock.wood
  assert.equal(jobIssue(s,'mom','grow'),'winter')
  assert.equal(assign(s,'mom','grow'),false)
  r.schedule({job:()=> 'rest'})
  assert.ok(s.weather.prepared)
  assert.equal(s.stock.wood,logs-hazards.frost.cost.wood)
  const result=r.overnight()
  assert.ok(result.weather.prepared)
  assert.equal(s.life.fire,false)
  assert.equal(s.stock.wood,logs-hazards.frost.cost.wood)
  const after=feedStatus(s.life,s.day)
  for(const kind of ['grain','hay']){
    assert.equal(after.stock[kind],stock[kind]-1)
    assert.equal(after.reserve[kind],0)
  }
  for(const a of herd)assert.ok(animal(s.life,a.id).health>0,a.id)
  const food=result.lines.find(line=>line.job==='grow')?.amount?.food??0
  assert.equal(food,0)
  return {fixture:'December frost',day,outside,food,tomato:[prior,bed.growth],
    wood:[wood,wood-1,logs,s.stock.wood],fodder:after.stock,seconds:+(r.elapsed-start).toFixed(1)}
}

if(import.meta.main){
  const run=walkedHousehold(Number(process.argv[2]??0))
  errands(run)
  for(const busy of [false,true])console.log(JSON.stringify(workday(run,busy)))
  console.log(JSON.stringify(winter(run.s.seed)))
}
