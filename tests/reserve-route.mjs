// Twelve days of morning errands followed by confirmed bedside shifts and rations.
// This measures the active route. The rest of each day is resolved by dawn.
import assert from 'node:assert/strict'
import {goods} from '../src/core/provisions.js'
import {penValve,penWater,valveAction} from '../src/core/pen-water.js'
import {useFixture} from '../src/core/farm-fixtures.js'
import {herd,animal} from '../src/core/animal-needs.js'
import {feedStatus} from '../src/core/livestock.js'
import {reservePlan} from './reserve-plan.mjs'
import {walkedHousehold} from './reserve-walk.mjs'

export function feed(r){
  const {s,p,w}=r,l=s.life
  const before=herd.map(a=>animal(l,a.id).hunger)
  const stock=feedStatus(l,s.day)
  if(valveAction(l)==='openValve'){
    r.walkTo(penValve.stand,'penValve')
    const tank=penWater(l).tank
    let opened=false
    w.player.face(penValve)
    assert.notEqual(w.player.perform('handleItem',1.42,()=>{
      assert.equal(useFixture(s,p,penValve,'openValve'),'flowing')
      opened=true
    }),false)
    r.waitFor(()=>opened&&penWater(l).tub>0&&(penWater(l).tank<tank||!penWater(l).open),'water trough')
  }
  for(const [take,give,kind] of [['straw','feed','hay'],['grain','scatter','grain']]){
    r.chore(take)
    assert.equal(p.feedCarry,kind)
    r.chore(give)
    assert.ok(!p.feedCarry)
    const left=feedStatus(l,s.day)
    assert.equal(left.stock[kind]+left.reserve[kind],stock.stock[kind]+stock.reserve[kind]-1)
    r.waitFor(()=>feedStatus(l,s.day)[kind+'Time']==null,kind)
  }
  for(const [i,a] of herd.entries())assert.ok(animal(l,a.id).hunger<before[i],a.id)
}

export function errands(run,care=false){
  const plan=reservePlan(run.s)
  run.tick()
  if(plan.getLogs||plan.needWater||care){
    run.through('yard')
    if(plan.needWater)run.water('pump')
    if(care)feed(run)
    if(plan.getLogs)run.chore('split')
    run.through('hall')
  }
  run.schedule(plan)
  const meals=run.s.life.plan.meals.map(m=>m.ate.join(',')).join('/')
  const from=Math.floor(run.s.minute)
  run.overnight()
  return {meals,from,...plan}
}

if(import.meta.main){
  const seed=Number(process.argv[2]??0),duration=12
  const run=walkedHousehold(seed),{s}=run
  const care=process.argv.includes('--feed')
  for(let d=1;d<=duration;d++){
    const start=run.elapsed
    const {meals,from,getLogs,needWater}=errands(run,care)
    if(care)for(const a of herd)assert.ok(animal(s.life,a.id).health>0,a.id+' day '+d)
    console.log(d,getLogs?'wood':'-',needWater?'water':'-',(run.elapsed-start).toFixed(1),from,s.stock.wood,s.stock.food,s.stock.water,meals)
  }
  assert.ok(!s.ending&&s.stock.food>goods.food.start&&s.stock.water>goods.water.start)
  const animals=herd.filter(a=>animal(s.life,a.id).health>0).length
  console.log({seed,care,animals,elapsed:+run.elapsed.toFixed(1),secondsPerDay:+(run.elapsed/duration).toFixed(2),stock:s.stock})
}
