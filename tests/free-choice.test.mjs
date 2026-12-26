import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,decision} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {gate,moveZone} from '../src/core/grounds.js'
import {depth} from '../src/core/gait.js'
import {patrol} from '../src/core/rounds.js'
import {practice} from '../src/core/fieldwork.js'
import {travel} from '../src/core/expeditions.js'
import {places,pursuits} from '../src/core/provisions.js'

test('远行地点和任务独立选择，操作奖励不串地点或任务',()=>{
  const s=estate(newHousehold(0)),crew=['zhou']
  decision(s,'refuse')
  s.minute=420
  const trip=(region,task,trial)=>travel(structuredClone(s),region,task,crew,'assist','steady',trial).amount
  for(const region of Object.keys(places))for(const task of Object.keys(pursuits)){
    const trial=practice(s,{crew,region,task})
    for(let i=0;i<trial.rounds;i++)assert.ok(trial.mark(task==='search'?i:trial.target()))
    const expected=trip(region,task)
    for(const [item,n] of Object.entries(trial.reward()))expected[item]=(expected[item]||0)+n
    assert.deepEqual(trip(region,task,trial),expected)
    const elsewhere=Object.keys(places).find(id=>id!==region)
    const different=Object.keys(pursuits).find(id=>id!==task)
    assert.deepEqual(trip(elsewhere,task,trial),trip(elsewhere,task))
    assert.deepEqual(trip(region,different,trial),trip(region,different))
  }
})

test('来客独自通过铁门，留在登记处的主角无需先回屋让路',()=>{
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const keeper=w.player.person,guest=w.people.gu.person
  moveZone(w.player,'yard',gate,1.2)
  guest.memory.say('sign')
  assert.ok(w.admit())
  const tour=patrol(guest)
  assert.equal(tour.availableAt('barn'),undefined)
  s.life.gate=false
  assert.ok(decision(s,'admit'))
  let nearest=Infinity
  for(let i=0;i<1800&&guest.arriving;i++){
    w.tick(1/60)
    advanceLife(s,w,1/60)
    if(guest.zone===keeper.zone)nearest=Math.min(nearest,Math.hypot(keeper.x-guest.x,(keeper.y-guest.y)/depth))
  }
  assert.ok(nearest>90&&Number.isFinite(nearest),'clearance '+nearest)
  assert.deepEqual([keeper.zone,keeper.x,keeper.y],['yard',...gate])
  assert.equal(guest.zone,'hall')
  assert.ok(!guest.arriving)
  const barn=tour.availableAt('barn')
  assert.equal(barn.location,'grainStore')
  assert.equal(tour.availableAt('indoor'),undefined)
  assert.equal(tour.completed,0)
  tour.enter(barn)
  assert.equal(tour.availableAt('barn'),undefined)
  assert.equal(patrol(guest,tour.completed).availableAt('indoor').location,'washroom')
})
