// Node campaign simulation only. No rendering, storage or network access.
import {advanceClock} from '../src/core/bedtime-skip.js'
import {reservePlan} from './reserve-plan.mjs'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,decision,dawn} from '../src/core/estate.js'
import {initLife,newMorning,advanceLife} from '../src/core/daily-life.js'
import {syncPeople} from '../src/core/checkpoint.js'
import {build,assign,members,goods} from '../src/core/provisions.js'
import {prepare} from '../src/core/weather.js'
import {enterZone,sites,door} from '../src/core/grounds.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {finishChore,chores} from '../src/core/yard-work.js'
import {handleWater} from '../src/core/drinking.js'
import {toolHit} from '../src/core/river.js'
import {canMeet,choicesFor} from '../src/core/conversation.js'

const seed=Number(process.argv[2]??0)
const duration=12
const w=newHousehold(seed),s=estate(w),p=w.player.person
initLife(s,w)
assert.ok(decision(s,'refuse'))
syncPeople(s,w)
let elapsed=0
function tick(){
  const dt=.1
  advanceClock(s,p,dt)
  advanceLife(s,w,dt)
  w.tick(dt)
  elapsed+=dt
}
function waitFor(done,key){
  const start=elapsed
  while(!done()&&elapsed-start<100)tick()
  assert.ok(done(),key+' day '+s.day)
}
function walkTo(at,key){
  let arrived=false
  assert.notEqual(w.player.go(at,()=>arrived=true),false)
  waitFor(()=>arrived,key)
}
function through(zone){
  walkTo(door[p.zone],zone)
  assert.ok(enterZone(w,w.player,zone))
}
function split(){
  walkTo(sites.woodlot.at,'woodlot')
  let completed=false
  const job=chores.split,day=s.day
  const [x,y]=sites.woodlot.iconAt
  assert.ok(toolHit('split',[x,y],[x,y+70]))
  assert.notEqual(w.player.perform(job.task,job.seconds,()=>{
    assert.ok(finishChore(s,w,p,'split',day))
    completed=true
  }),false)
  w.player.person.active.chore='split'
  waitFor(()=>completed,'split')
}
function pump(){
  walkTo(sites.well.at,'well')
  let filled=false
  assert.equal(handleWater(s,w.player,'pump',null,reason=>{
    assert.equal(reason,null)
    filled=true
  }),null)
  waitFor(()=>filled,'pump')
}
function ask(id,task){
  if(s.people[id].job===task)return
  const target=w.people[id].person
  let met=false,free=true
  const waiting=elapsed
  while(!met&&elapsed-waiting<160){
    // A moving cook may come into speaking range before the old meeting
    // spot is reachable. Select them again instead of waiting at the chair.
    if((free||canMeet(p,target))&&!target.private&&!target.serving&&!target.active&&!target.exchange){
      free=false
      w.approach(id,()=>met=true,()=>free=true,true)
    }
    tick()
  }
  assert.ok(met,id+' day '+s.day+' '+JSON.stringify([target.zone,target.task,p.x,p.y,target.x,target.y]))
  assert.ok(choicesFor(s,p,target,{room:true}).some(row=>row.id==='life-duty'))
  assert.ok(assign(s,id,task))
}

for(let d=1;d<=duration;d++){
  const start=elapsed
  const {getLogs,needWater,job}=reservePlan(s)
  tick()
  if(getLogs||needWater){
    through('yard')
    if(needWater)pump()
    if(getLogs)split()
    through('hall')
  }
  if(d===1){
    assert.ok(build(s,'garden'))
    assert.ok(build(s,'well'))
  }
  for(const id of ['mom','dad'])ask(id,job(id))
  walkTo(bedroomItems.ownBed.at,'ownBed')
  if(s.weather&&!prepare(s))assert.equal(s.weather.id,'flood')
  assert.ok(assign(s,'zhou',job('zhou')))
  const meals=s.life.plan.meals.map(m=>m.ate.join(',')).join('/')
  const result=dawn(s)
  syncPeople(s,w)
  newMorning(s,w)
  assert.equal(result.lines.some(l=>l.missed),false)
  assert.deepEqual(members(s),['zhou','dad','mom'])
  console.log(d,getLogs?'wood':'-',needWater?'water':'-',(elapsed-start).toFixed(1),s.stock.wood,s.stock.food,s.stock.water,meals)
}
assert.ok(!s.ending&&s.stock.food>goods.food.start&&s.stock.water>goods.water.start)
console.log({seed,elapsed,secondsPerDay:elapsed/duration,stock:s.stock})
