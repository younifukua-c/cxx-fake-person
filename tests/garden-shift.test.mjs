import test from 'node:test'
import assert from 'node:assert/strict'
import {walkedHousehold} from './reserve-walk.mjs'
import {gardenState,earth,planted,stepGarden} from '../src/core/garden.js'
import {assign,build,overnight} from '../src/core/provisions.js'
import {dawn} from '../src/core/estate.js'
import {gardenShift} from '../src/core/garden-stock.js'

function setup(){
  const h=walkedHousehold(0),{s}=h
  assert.ok(build(s,'garden'))
  const g=gardenState(s)
  g.beds=g.beds.map(earth)
  for(const [id,p] of Object.entries(s.people)){
    p.rations=false
    if(p.home)assert.ok(assign(s,id,id==='zhou'?'grow':'rest'))
  }
  s.stock.seed=0
  return h
}
const row=(s,order)=>overnight(s,order).find(l=>l.id==='zhou')
const due=s=>({from:s.minute,day:s.day})

test('夜畦 · 空畦没种、无水、有待覆土的手播种子，均不扣料不产粮',()=>{
  let {s}=setup()
  const before=structuredClone(s.stock)
  assert.ok(row(s).missed)
  assert.deepEqual(s.stock,before)
  assert.equal(s.lastNight.records.zhou.finish,s.lastNight.records.zhou.start)
  s=setup().s
  s.stock.seed=1;s.stock.water=0
  assert.ok(row(s).missed)
  assert.equal(s.stock.seed,1)
  s=setup().s
  const g=s.life.garden
  s.stock.seed=1;s.stock.water=1
  for(const b of g.beds){b.seed='tomato';b.grains.push({kind:b.seed,x:0,z:0})}
  assert.ok(row(s).missed)
  assert.deepEqual([s.stock.water,s.stock.seed,g.harvest],[1,1,0])
})
test('夜畦 · 中断、旧指令与读档不补造，拆包只用一粒，夜播不补长白天',()=>{
  const absent=setup().s
  absent.stock.seed=1
  const before=structuredClone(absent.stock)
  absent.people.zhou.awaitingEntry=true
  assert.ok(row(absent).missed)
  assert.equal(dawn(absent,{day:0,from:absent.minute}),undefined)
  assert.deepEqual(absent.stock,before)
  const h=setup(),{s}=h,g=s.life.garden
  s.stock.seed=1
  const result=row(s,due(s))
  assert.deepEqual(result.source,{action:'sow',index:0,crop:'greens',sowing:1,water:1})
  assert.deepEqual([g.water,g.loose.greens,s.stock.seed,s.stock.water,s.stock.food],[3,23,0,before.water-1,before.food])
  assert.equal(g.beds[0].grains.length,1)
  h.reload()
  const loaded=h.s
  assert.equal(gardenShift(loaded,'zhou',s.lastNight.records.zhou.finish,false),undefined)
  assert.deepEqual(loaded.life.garden,g)
  loaded.minute=s.lastNight.records.zhou.finish
  stepGarden(loaded,h.w)
  assert.equal(loaded.life.garden.beds[0].growth,0)
  assert.equal(loaded.life.garden.beds[0].moisture,100)
})
test('夜畦 · 熟果无水无种仍可采，三人一果只入账一次，跨档不重采',()=>{
  const h=setup(),{s}=h,g=s.life.garden
  g.beds[3]=planted('tomato',100)
  g.beds[3].sowing=4
  s.stock.water=0
  s.life.followCalendar=false;s.life.season='winter'
  for(const id of ['mom','dad'])assert.ok(assign(s,id,'grow'))
  const food=s.stock.food,order=due(s)
  const {lines}=dawn(s,order)
  assert.deepEqual(lines.filter(l=>l.amount).map(l=>l.source.fruitId),['tomato/3/4/1'])
  assert.equal(lines.filter(l=>l.missed).length,2)
  assert.deepEqual([s.stock.food,g.harvest,g.beds[3].trusses,g.beds[3].growth],[food+1,1,1,83])
  h.reload()
  assert.equal(dawn(h.s,order),undefined)
  assert.equal(h.s.stock.food,food+1)
})
