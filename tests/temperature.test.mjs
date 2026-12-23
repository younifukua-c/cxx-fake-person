import {test} from 'node:test'
import assert from 'node:assert/strict'
import {estate,advance,decision} from '../src/core/estate.js'
import {newHousehold} from '../src/core/household.js'
import {handling} from '../src/core/handling.js'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {fixtures} from '../src/core/room.js'
import {sites} from '../src/core/grounds.js'
import {initLife,newMorning,advanceLife} from '../src/core/daily-life.js'
import {seasons,climate,surface,setSeason,steamLevel,foodTemperature,portionTemperature,
  lightFire,switchOn,cooling,kitchenHeat} from '../src/core/temperature.js'
import {volunteer,availableGear,takeGear,stopService,needsProtection} from '../src/core/hot-dishes.js'

function household(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  decision(s,'refuse')
  syncPeople(s,w)
  s.day=2;s.minute=325
  newMorning(s,w)
  return {s,w,m:s.life.plan.meals[0]}
}
function until({s,w},test,limit=320){
  const end=s.minute+limit
  while(s.minute<end&&!test()){
    advance(s,.24)
    advanceLife(s,w,.16)
    w.tick(.16)
  }
  assert.ok(test(),JSON.stringify(s.life.plan.meals[0]))
}
function reload({s,w}){
  const snap=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  return {s:snap.estate,w:restoreWorld(snap),m:snap.estate.life.plan.meals[0]}
}
test('season, night and weather influence condensation; every room and yard fixture has a temperature',()=>{
  const {s,w}=household()
  const original=structuredClone(s.life.plan)
  for(const id of seasons){
    setSeason(s,id)
    for(const key of [...fixtures.map(row=>row[0]),...Object.keys(sites)])assert.ok(Number.isFinite(surface(s,key)))
    assert.ok(climate(s,210).yard<climate(s,870).yard)
    assert.ok(steamLevel(61,climate(s,210))>steamLevel(61,climate(s,870)))
  }
  const winter=climate(s)
  setSeason(s,'summer')
  assert.ok(steamLevel(64,winter)>steamLevel(64,climate(s)))
  assert.equal(steamLevel(24,winter),0)
  assert.equal(kitchenHeat(s,w.all).pot,0)
  const base=climate(s)
  s.weather={id:'frost'}
  assert.ok(climate(s).hall<base.hall)
  assert.equal(setSeason(s,'nonsense'),false)
  assert.deepEqual(s.life.plan,original)
  assert.ok(w.all.every(p=>p.traits.length===0))
})
test('heat follows game time, survives room heat changes, and serving bowls cool faster than the pot',()=>{
  const {s,m}=household()
  const initial=surface(s,'tv')
  switchOn(s,'tv')
  lightFire(s,true)
  s.minute+=20
  assert.ok(surface(s,'tv')>initial)
  assert.ok(needsProtection(surface(s,'stove')))
  m.began=240;m.ready=340;m.heat={time:340,value:82}
  m.portions={dad:{...m.heat}}
  const start=foodTemperature(s,m)
  assert.equal(foodTemperature(s,m),start)
  assert.ok(portionTemperature(s,m,'dad')<start)
  setSeason(s,'winter')
  assert.equal(foodTemperature(s,m),start)
  lightFire(s,false)
  assert.equal(foodTemperature(s,m),start)
  s.minute+=70
  assert.ok(foodTemperature(s,m)<start)
  assert.ok(!needsProtection(surface(s,'stove')))
  const once=cooling(s,86,308,376,38)
  assert.ok(Math.abs(cooling(s,cooling(s,86,308,334,38),334,376,38)-once)<1e-10)
})
test('two pairs and one cloth are exclusive; with no protection the cook waits for the rim to cool',()=>{
  const g=household(),{s,w,m}=g
  const [a,b,c,d]=w.all
  for(const p of [a,b,d])assert.equal(takeGear(w,p,80),true)
  assert.deepEqual([a.heatGear,b.heatGear,d.heatGear],['amber','blue','towel'])
  assert.equal(takeGear(w,c,80),false)
  until(g,()=>c.serving==='rack'&&m.service.until!=null&&s.minute>m.service.until+1)
  assert.equal(m.lift,undefined)
  assert.equal(m.ready,undefined)
  until(g,()=>!!m.ready)
  assert.equal(m.lift.gear,null)
  assert.ok(!needsProtection(m.lift.contact))
})
test('the player fetches a folded cloth, carries a steaming bowl, reloads and returns the cloth once',()=>{
  const g=household(),{s,w,m}=g
  until(g,()=>!!m.began)
  const before=s.stock.food
  assert.ok(volunteer(s,w,'towel'))
  assert.equal(availableGear(w).length,3)
  until(g,()=>w.player.person.serving==='table'&&w.player.person.walking)
  assert.equal(m.lift.who,'zhou')
  assert.equal(m.lift.gear,'towel')
  assert.equal(availableGear(w).length,2)
  const heat=kitchenHeat(s,w.all)
  assert.equal(heat.pot,0)
  assert.ok(heat.portions.zhou>0)
  const resumed=reload(g)
  assert.equal(foodTemperature(resumed.s,resumed.m),foodTemperature(s,m))
  until(resumed,()=>resumed.m.ready&&!resumed.m.service)
  assert.equal(kitchenHeat(resumed.s,resumed.w.all).pot,0)
  assert.ok(kitchenHeat(resumed.s,resumed.w.all).table>0)
  assert.equal(resumed.s.life.cues.filter(c=>c.type==='meal').length,1)
  assert.equal(resumed.s.stock.food,before)
  assert.equal(availableGear(resumed.w).length,3)
  assert.ok(!resumed.w.player.person.reserved)
})
test('withdrawing before pickup frees the pair and the cook serves instead',()=>{
  const g=household(),{s,w,m}=g
  until(g,()=>!!m.began)
  assert.ok(volunteer(s,w,'auto'))
  until(g,()=>w.player.person.serving==='pot')
  assert.equal(w.player.person.heatGear,'amber')
  stopService(w,m)
  assert.equal(availableGear(w).length,3)
  until(g,()=>m.ready&&!m.service)
  assert.equal(m.lift.who,'mom')
  assert.equal(m.lift.gear,'amber')
  assert.equal(availableGear(w).length,3)
  assert.equal(s.life.cues.filter(c=>c.type==='meal').length,1)
})
test('guest handoff uses different pairs, the bowl cools, then releases all gear',()=>{
  const w=newHousehold(23,true)
  const props=handling(w)
  props.deliver()
  let seen=false,first
  for(let i=0;i<45*60;i++){
    w.tick(1/60);props.tick(1/60)
    if(props.soup.owner==='mom'){
      assert.equal(availableGear(w).length,1)
      assert.notEqual(w.player.person.heatGear,w.people.mom.person.heatGear)
      first??=props.soup.temperature
    }
    if(props.soup.owner==='gu')seen=true
  }
  assert.ok(seen)
  assert.ok(first>props.soup.temperature)
  assert.equal(availableGear(w).length,3)
})
