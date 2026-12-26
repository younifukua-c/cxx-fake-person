import assert from 'node:assert/strict'
import {test} from 'node:test'
import {canopyWeather} from '../src/core/canopy-weather.js'
import {rainfallAt} from '../src/core/rain-cycle.js'
import {setSeason} from '../src/core/temperature.js'
import {newHousehold} from '../src/core/household.js'
import {estate,decision,advance,dawn} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'

const day=(seed=0,season='autumn',id='clear')=>({
  seed,day:2,minute:540,life:{season},weather:{id},cases:[]
})
const snap=s=>JSON.parse(JSON.stringify(s))
const close=(a,b,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b)

test('rain increases the chance of wind without forcing it and gusts start and fade smoothly',()=>{
  let dry=0,wet=0,raining=0
  for(let seed=0;seed<12;seed++){
    const a=day(seed),b=day(seed,'autumn','flood')
    let previous=canopyWeather(a).wind
    for(let minute=540;minute<800;minute+=.25){
      a.minute=b.minute=minute
      const calm=canopyWeather(a),storm=canopyWeather(b)
      assert.ok(storm.wind>=calm.wind&&storm.wind<=1&&calm.wind>=0)
      assert.ok(Math.abs(calm.wind-previous)<.06)
      close(Math.hypot(calm.dx,calm.dz),1)
      previous=calm.wind
      if(rainfallAt(b)<.8)continue
      raining++
      if(calm.wind>0)dry++
      if(storm.wind>0)wet++
    }
  }
  assert.ok(dry>0&&wet>dry*1.5&&wet<raining,{dry,wet,raining})
})

test('pausing, rewinding a view, reloading and skipping time do not resample gusts or detach more leaves',()=>{
  const s=day(7,'autumn','leak'),reused={}
  const start=snap(s)
  const frame=canopyWeather(s)
  assert.equal(canopyWeather(s,reused),reused)
  assert.deepEqual(reused,frame)
  assert.deepEqual(s,start)
  for(let minute=541;minute<1420;minute+=.5){
    s.minute=minute
    const old=reused.loss
    canopyWeather(s,reused)
    assert.ok(reused.loss>=old)
  }
  assert.deepEqual(canopyWeather(snap(s)),reused)
  s.minute=start.minute
  assert.deepEqual(canopyWeather(s),frame)
  for(const partial of [undefined,{}, {day:1},{minute:800},{seed:12,life:{}}]){
    assert.ok(Object.values(canopyWeather(partial)).every(Number.isFinite))
  }
})

test('early and late autumn share the same age and weather history across dawn',()=>{
  const s=day(0,'autumn','flood')
  const at=t=>{s.minute=t;return canopyWeather(s)}
  const quiet=at(540),gust=at(689)
  assert.equal(quiet.wind,0)
  assert.ok(gust.lossRate>quiet.lossRate*5)
  close((at(689.001).loss-at(688.999).loss)/.002,gust.lossRate,1e-8)
  const last=at(1439)
  s.cases.unshift({day:s.day,weather:s.weather})
  s.weather=undefined
  s.day++
  const dawn=at(325)
  const dry=snap(s)
  dry.cases[0].weather.id='clear'
  assert.ok(dawn.loss>=last.loss&&dawn.loss>canopyWeather(dry).loss)
  assert.deepEqual(dawn,canopyWeather(snap(s)))
  let p=dawn
  for(let next=4;next<=30;next++){
    s.cases.unshift({day:s.day})
    s.day=next
    const f=canopyWeather(s)
    assert.ok(f.loss>=p.loss&&f.loss<=1&&f.yellow>=p.yellow&&f.yellow<=1)
    p=f
  }
  assert.equal(p.yellow,1)
  assert.ok(p.loss>.99&&p.loss<1)
  s.seed=2
  assert.equal(canopyWeather(s).loss,1)
})

test('changing seasons preserves attachment until winter strips the tree or a few leaves survive',()=>{
  for(const seed of [0,1]){
    const s=day(seed)
    const before=canopyWeather(s)
    setSeason(s,'winter')
    const cold=canopyWeather(s)
    assert.equal(cold.cycle,before.cycle)
    assert.equal(cold.loss,before.loss)
    assert.equal(cold.yellow,before.yellow)
    s.day++
    const late=canopyWeather(s)
    assert.ok(late.loss>before.loss&&late.loss<1)
    s.day+=2
    const bare=canopyWeather(s)
    assert.equal(bare.loss===1,seed===0)
    assert.ok(bare.loss>.999)
    setSeason(s,'spring')
    const bud=canopyWeather(s)
    assert.equal(bud.loss,bare.loss)
    assert.equal(bud.cycle,bare.cycle)
    s.day+=2
    const opening=canopyWeather(s)
    close(opening.loss,bud.loss*.5)
    assert.equal(opening.lossRate,0)
    assert.equal(opening.cycle,bare.cycle)
    s.day+=2
    const open=canopyWeather(s)
    assert.equal(open.loss,0)
    assert.notEqual(open.cycle,bare.cycle)
    setSeason(s,'summer')
    assert.equal(canopyWeather(s).cycle,open.cycle)
    s.day++
    assert.ok(canopyWeather(s).loss<.025)
  }
})

test('a real checkpoint and a direct time jump replay the same season and storm exposure',()=>{
  const world=newHousehold(1),s=estate(world)
  initLife(s,world)
  decision(s,'refuse')
  setSeason(s,'winter')
  advance(s,150)
  dawn(s)
  const frame=canopyWeather(s)
  const copy=snap(checkpoint(s,world,{box:{},soup:{}},{}))
  restoreWorld(copy)
  assert.deepEqual(canopyWeather(copy.estate),frame)
  for(let i=0;i<720;i++){
    advance(s,1)
    canopyWeather(s)
  }
  advance(copy.estate,720)
  assert.deepEqual(canopyWeather(s),canopyWeather(copy.estate))
})
