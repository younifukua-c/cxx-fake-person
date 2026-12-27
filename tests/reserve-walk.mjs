// Drive the same navigation, timed callbacks and life clock as the room.
// No browser, GPU, file-backed save or test-only character relocation.
import assert from 'node:assert/strict'
import {advanceClock} from '../src/core/bedtime-skip.js'
import {newHousehold} from '../src/core/household.js'
import {estate,decision,dawn} from '../src/core/estate.js'
import {nightPlan} from '../src/core/night-plan.js'
import {initLife,newMorning,advanceLife,hurry} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {homeWeather} from '../src/core/home-gear.js'
import {build,assign,members} from '../src/core/provisions.js'
import {prepare} from '../src/core/weather.js'
import {enterZone,sites,door} from '../src/core/grounds.js'
import {stops} from '../src/core/room.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {finishChore,chores,choreSpot,obstacle,hayGripHeight} from '../src/core/yard-work.js'
import {handleWater} from '../src/core/drinking.js'
import {toolHit,riverTools} from '../src/core/river.js'
import {canMeet,choicesFor} from '../src/core/conversation.js'

export function walkedHousehold(seed,startDay=1){
  let w=newHousehold(seed),s=estate(w),p=w.player.person,elapsed=0
  // A separate calendar fixture can open on the eve of a winter forecast.
  // Do this before initializing any dated needs, animals, crops or plans.
  s.day=startDay
  initLife(s,w)
  assert.ok(decision(s,'refuse'))
  syncPeople(s,w)
  function tick(){
    const dt=.1
    advanceClock(s,p,dt)
    advanceLife(s,w,dt)
    w.tick(dt)
    homeWeather(s,w.all,dt)
    elapsed+=dt
  }
  function waitFor(done,key,limit=100){
    const start=elapsed
    while(!done()&&elapsed-start<limit)tick()
    assert.ok(done(),key+' day '+s.day+' minute '+Math.round(s.minute)+' at '+[p.zone,p.x,p.y,p.task])
  }
  function walkTo(at,key,jog=false){
    let arrived=false
    assert.notEqual(w.player.go(at,()=>arrived=true),false,key)
    if(jog)assert.ok(hurry(s,p),key)
    waitFor(()=>arrived,key)
  }
  function through(zone,jog=false){
    walkTo(door[p.zone],zone,jog)
    // Clear the other person's landing before retrying a busy doorway.
    const start=elapsed
    while(!enterZone(w,w.player,zone)){
      assert.ok(elapsed-start<20,'blocked doorway '+zone+' day '+s.day)
      walkTo(p.zone==='yard'?[489,451]:stops.exit,'step aside')
      for(let i=0;i<5;i++)tick()
      walkTo(door[p.zone],zone)
    }
  }
  function chore(id,jog=false){
    const spot=choreSpot(id,p)
    walkTo(spot.at,id,jog)
    assert.equal(obstacle(s,p,id),'',id)
    if(riverTools[id]){
      const [x,y]=spot.iconAt
      assert.ok(toolHit(id,[x,y],[x,y+(id==='split'?70:-70)]))
    }
    let completed=false
    const job=chores[id],day=s.day
    p.target=riverTools[id]?.face??spot.face??-1.6
    assert.notEqual(w.player.perform(job.task,job.seconds,()=>{
      assert.ok(finishChore(s,w,p,id,day),id)
      completed=true
    }),false)
    p.active.chore=id
    if(id==='straw')p.active.rackHeight=hayGripHeight(s,p,id)
    waitFor(()=>completed,id)
  }
  function water(action,id){
    if(action==='pump')walkTo(sites.well.at,'well')
    let completed=false
    assert.equal(handleWater(s,w.player,action,id,reason=>{
      assert.equal(reason,null,action)
      completed=true
    }),null,action)
    waitFor(()=>completed,action)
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
  function reload(){
    const {day,minute}=s
    const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
    s=saved.estate
    w=restoreWorld(saved)
    p=w.player.person
    assert.equal(s.day,day)
    assert.equal(s.minute,minute)
    assert.equal(p.zone,saved.hero.zone)
    assert.ok(Math.hypot(p.x-saved.hero.x,p.y-saved.hero.y)<1)
  }
  function schedule({job}){
    if(s.day===1){
      assert.ok(build(s,'garden'))
      assert.ok(build(s,'well'))
    }
    for(const id of ['mom','dad'])ask(id,job(id))
    walkTo(bedroomItems.ownBed.at,'ownBed')
    if(s.weather&&!prepare(s))assert.equal(s.weather.id,'flood')
    assert.ok(assign(s,'zhou',job('zhou')))
  }
  function overnight(){
    const {zone,x,y}=p
    const order=nightPlan(s,p)
    assert.ok(order.sleep)
    if(!order.asleep)assert.ok(order.food&&order.water)
    const result=dawn(s,order)
    syncPeople(s,w)
    newMorning(s,w)
    assert.deepEqual([p.zone,p.x,p.y],[zone,x,y])
    assert.equal(result.lines.some(l=>l.missed),false)
    assert.deepEqual(members(s),['zhou','dad','mom'])
    return result
  }
  return {get w(){return w},get s(){return s},get p(){return p},get elapsed(){return elapsed},
    tick,waitFor,walkTo,through,chore,water,ask,reload,schedule,overnight}
}
