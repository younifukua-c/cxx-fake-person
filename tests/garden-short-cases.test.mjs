import test from 'node:test'
import assert from 'node:assert/strict'
import {walkedHousehold} from './reserve-walk.mjs'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {advance,dawn} from '../src/core/estate.js'
import {newMorning} from '../src/core/daily-life.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {nightPlan} from '../src/core/night-plan.js'
import {assign,build,members} from '../src/core/provisions.js'
import {earth,gardenState,stepGarden} from '../src/core/garden.js'
import {ripeBed,takeHarvest} from '../src/core/garden-stock.js'
import {useWater} from '../src/core/drinking.js'
import {climate} from '../src/core/temperature.js'

const evening=18*60,dayMinutes=24*60
const trace=data=>{if(process.env.PINEVEIL_LEDGER==='1')console.log(JSON.stringify(data))}
const weather=s=>[s.day,s.weather?.id,Array.from({length:96},(_,i)=>{
  const {yard,intensity}=climate(s,i*15+7.5)
  return [yard,intensity]
})]

// As in the short supply ledger, position the actor at the fixture.
// Only nightSchedule reports working minutes. No timed walk or UI is implied.
function settle(s,w){
  assert.equal(s.minute,evening)
  moveZone(w.player,'hall',bedroomItems.ownBed.at,0)
  const plan=nightPlan(s,w.player.person)
  assert.ok(plan.sleep&&plan.food&&plan.water)
  const {lines,outcome}=dawn(s,plan)
  assert.equal(outcome,'quiet')
  const {records}=s.lastNight
  syncPeople(s,w)
  newMorning(s,w)
  assert.deepEqual(members(s),['zhou','dad','mom'])
  return {lines,records}
}

function emptyGarden(){
  const {s,w}=walkedHousehold(0,281) // July 8, one common summer checkpoint
  assert.ok(build(s,'garden'))
  const g=gardenState(s)
  g.beds=g.beds.map(earth)
  s.stock.seed=0
  for(const id of members(s))assert.ok(assign(s,id,id==='zhou'?'grow':'rest'))
  return JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{}))
}

function seedCase(save,grains){
  const snapshot=JSON.parse(save),w=restoreWorld(snapshot),s=snapshot.estate
  const g=gardenState(s),sky=[],nights=[]
  g.loose.greens=grains
  let ready
  for(let day=0;day<3;day++){
    const {food,water}=s.stock
    sky.push(weather(s))
    moveZone(w.player,'yard',sites.well.at,0)
    assert.equal(useWater(s,w.player.person,'pump'),null)
    stepGarden(s,w)
    const bed=g.beds[0],morning=bed.growth
    assert.equal(ripeBed(g),-1)
    // Use the actual clock, including skipped nights. Resolve the crossing
    // to one game minute without writing either growth or moisture.
    while(s.minute<evening){
      const before=bed.growth,minute=s.minute
      const step=before>=99&&before<100?1:15
      if(step===1)assert.equal(takeHarvest(s,g,0),'unripe')
      advance(s,Math.min(step,evening-s.minute))
      assert.ok(s.minute>minute,'clock stopped before the evening shift')
      stepGarden(s,w)
      if(before<100&&ripeBed(g)>=0){
        assert.equal(step,1)
        ready={day:s.day,minute:s.minute}
      }
      assert.equal(s.stock.food,food)
    }
    const growth=bed.growth
    const {lines,records}=settle(s,w)
    assert.equal(lines.length,1)
    const [line]=lines
    assert.deepEqual([line.id,line.job],['zhou','grow'])
    const meals=Object.values(records).filter(r=>r.ate).length
    assert.ok(Object.values(records).every(r=>r.drank))
    const crop=line.amount?.food??0
    assert.equal(s.stock.food,food+crop-meals)
    assert.equal(s.stock.water,water+1-3-(line.source?.water??0))
    assert.deepEqual([s.stock.seed,g.loose.tomato,g.loose.greens],[0,0,0])
    nights.push({morning,growth,source:line.source,missed:!!line.missed,crop,meals,finish:records.zhou.finish})
    if(day===0){
      assert.equal(bed.growth,0)
      assert.deepEqual([Number(bed.buried),bed.grains.length],[grains,grains])
    }
  }
  trace({grains,ready,nights})
  assert.equal(ripeBed(g),-1)
  assert.equal(g.harvest,grains)
  return {sky,ready,nights}
}

test('同档空畦只差一粒青菜籽，跨夜按真实时钟长到成熟才入账一次',()=>{
  const save=emptyGarden(),zero=seedCase(save,0),one=seedCase(save,1)
  assert.deepEqual(zero.sky,one.sky)
  assert.equal(zero.ready,undefined)
  assert.ok(zero.nights.every(n=>n.missed&&!n.crop&&!n.growth))
  assert.deepEqual(one.nights.map(n=>n.crop),[0,0,1])
  const [plant,wait,pick]=one.nights
  assert.deepEqual([plant.source.action,plant.source.index,plant.source.crop,plant.source.sowing],['sow',0,'greens',1])
  assert.equal(plant.finish,21*60)
  assert.ok(wait.missed&&wait.morning>0&&wait.growth<100&&pick.morning<100)
  // Regression observation for this date, weather and weedy bed only.
  const elapsed=(one.ready.day-one.sky[0][0])*dayMinutes+one.ready.minute-plant.finish
  assert.equal(elapsed,2449)
  assert.equal(pick.source.action,'harvest')
  assert.equal(pick.growth,100)
  for(const k of ['index','crop','sowing'])assert.equal(pick.source[k],plant.source[k])
  assert.deepEqual([zero.nights[2].meals,pick.meals],[2,3])
})
