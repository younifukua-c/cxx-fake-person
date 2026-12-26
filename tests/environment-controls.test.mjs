import assert from 'node:assert/strict'
import {test} from 'node:test'
import {environmentFields,environmentValues,setEnvironment,resetEnvironment,environmentPinned,sceneClock} from '../src/core/environment-controls.js'
import {canopyWeather} from '../src/core/canopy-weather.js'
import {daylight} from '../src/core/sunlight.js'
import {climate,kitchenHeat} from '../src/core/temperature.js'
import {rainfallAt} from '../src/core/rain-cycle.js'
import {lightLevel} from '../src/render/sight.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {homeWeather} from '../src/core/home-gear.js'

const scene=()=>({seed:5,day:1,minute:1247,life:{season:'autumn',soilWater:.28},weather:{id:'frost',prepared:true}})

test('场景时间改变天色、太阳方位和雨带，保持剧情时钟、天气事件和存读状态',()=>{
  const s=scene()
  const saved=structuredClone(s)
  const old=environmentValues(s)
  assert.equal(sceneClock(null),undefined)
  assert.deepEqual(new Set(environmentFields.map(f=>f.key)),new Set(Object.keys(old)))
  const dusk=lightLevel(s)
  setEnvironment(s,'minute','520')
  setEnvironment(s,'weather','clear')
  const east=kitchenHeat(s,[]).sun
  assert.equal(sceneClock(s),520)
  assert.ok(lightLevel(s)<dusk&&east.x>0&&east.direct>0)
  setEnvironment(s,'minute',930)
  const west=kitchenHeat(s,[]).sun
  assert.ok(west.x<0&&west.y>0)
  setEnvironment(s,'minute',0)
  assert.equal(kitchenHeat(s,[]).sun.level,0)
  assert.equal(sceneClock(s),0)
  assert.deepEqual(s,saved)
  assert.deepEqual(environmentValues(structuredClone(s)),old)
  resetEnvironment(s)
  assert.deepEqual(environmentValues(s),old)
  delete s.weather
  assert.ok(rainfallAt(s)>0)
  setEnvironment(s,'minute',700)
  assert.equal(rainfallAt(s),0)
  setEnvironment(s,'minute',null)
  assert.ok(rainfallAt(s)>0)
})

test('从暴雨到无风细雨，控制值与场景和屋外实际淋湿联动，恢复后照常蒸发',()=>{
  const w=newHousehold(3),s=estate(w),p=w.player.person
  initLife(s,w)
  s.weather={id:'clear'}
  s.minute=690
  p.zone='yard';p.x=627;p.y=555
  homeWeather(s,w.all,0)
  assert.equal(rainfallAt(s),0)
  setEnvironment(s,'weather','storm')
  const storm=kitchenHeat(s,w.all)
  assert.equal(storm.air.intensity,1)
  assert.equal(storm.sun.direct,0)
  assert.equal(storm.sun.haze,1)
  assert.ok(storm.canopy.wind>.8)
  assert.equal(homeWeather(s,w.all,8),1)
  const wet=p.clothing.surface
  assert.ok(wet>0&&s.life.soilWater>0)
  assert.equal(w.people.dad.person.clothing.surface,0)
  setEnvironment(s,'wind',0)
  setEnvironment(s,'rain','9')
  assert.equal(canopyWeather(s).wind,0)
  assert.equal(climate(s).intensity,.09)
  assert.ok(environmentPinned(s,'rain'))
  setEnvironment(s,'rain',null)
  assert.equal(climate(s).intensity,1)
  setEnvironment(s,'weather','cloudy')
  assert.equal(environmentPinned(s,'wind'),false)
  assert.equal(rainfallAt(s),0)
  assert.ok(daylight(s,climate(s)).direct<.1)
  setEnvironment(s,'weather','natural')
  assert.equal(environmentPinned(s,'weather'),false)
  assert.equal(homeWeather(s,w.all,10),0)
  assert.ok(p.clothing.surface<wet)
  assert.equal(daylight(s,climate(s)).direct,1)
})

test('方向、土壤、叶色、落叶、环境温湿度与光强只作用在当前庄园，解除锁定后还原同一自然采样',()=>{
  const s=scene(),other=structuredClone(s)
  const before=environmentValues(other)
  const tree=canopyWeather(s,{})
  const changes={weather:'frost',wind:48,bearing:90,wetness:0,yellow:86,loss:100,light:39,haze:0,
    season:'winter',yard:-12.5,hall:23.5,humidity:73}
  for(const [key,value] of Object.entries(changes))assert.ok(setEnvironment(s,key,value))
  const v=environmentValues(s)
  for(const [key,value] of Object.entries(changes))assert.equal(v[key],value,key)
  const {sun,air,canopy}=kitchenHeat(s,[])
  assert.equal(canopy.dx,1)
  assert.ok(Math.abs(canopy.dz)<.0001)
  assert.equal(canopy.soil,0)
  assert.equal(canopy.loss,1)
  assert.equal(canopy.yellow,.86)
  assert.equal(sun.level,.39)
  assert.equal(sun.haze,0)
  assert.equal(air.humidity,.73)
  assert.equal(air.hall,23.5)
  assert.equal(air.yard,-12.5)
  assert.deepEqual(environmentValues(other),before)
  assert.equal(canopyWeather(s,tree).soil,0)
  resetEnvironment(s)
  assert.deepEqual(canopyWeather(s,tree),canopyWeather(other))
  assert.deepEqual(environmentValues(s),before)
})

test('拒绝未知参数和非法值，零值可固定，边界值经统一规范化',()=>{
  const s=scene()
  setEnvironment(s,'weather','frost')
  assert.equal(rainfallAt(s),0)
  for(const [key,value] of [['rain',false],['minute',''],['rain',NaN],['yard',Infinity],
    ['weather','__proto__'],['season','bogus'],['__proto__','storm'],['hall',[]]]){
    assert.equal(setEnvironment(s,key,value),false)
  }
  setEnvironment(s,'rain',-4)
  assert.ok(environmentPinned(s,'rain'))
  assert.equal(environmentValues(s).rain,0)
  setEnvironment(s,'rain',101)
  assert.equal(environmentValues(s).rain,100)
  setEnvironment(s,'minute',3000)
  assert.equal(sceneClock(s),1439)
  setEnvironment(s,'hall',13.84)
  assert.equal(environmentValues(s).hall,13.8)
  setEnvironment(s,'weather',null)
  assert.equal(environmentValues(s).rain,100)
})

test('四季切换联动气温、天光、树冠，重置后恢复当下自然状态',()=>{
  const s=scene()
  s.day=8
  s.minute=360
  s.weather={id:'clear'}
  const other=structuredClone(s)
  const states={}
  for(const season of ['spring','summer','autumn','winter']){
    assert.ok(setEnvironment(s,'season',season))
    const {air,sun,canopy}=kitchenHeat(s,[])
    const values=environmentValues(s)
    assert.equal(values.season,season)
    assert.equal(values.yard,Math.round(air.yard*10)/10)
    assert.equal(values.light,Math.round(sun.level*100))
    assert.equal(values.loss,Math.round(canopy.loss*100))
    assert.equal(values.yellow,Math.round(canopy.yellow*100))
    states[season]=values
  }
  assert.ok(states.summer.yard>states.spring.yard&&states.spring.yard>states.winter.yard)
  assert.ok(states.summer.light>states.winter.light)
  assert.ok(states.autumn.yellow>states.summer.yellow)
  assert.ok(states.winter.loss>states.spring.loss)
  assert.deepEqual(s,other)
  s.minute=other.minute=870
  assert.ok(setEnvironment(s,'season',null))
  assert.equal(environmentPinned(s,'season'),false)
  assert.deepEqual(environmentValues(s),environmentValues(other))
})

test('逐一核对风雨预设、方向向量与独立解除覆盖',()=>{
  const s=scene()
  const original=environmentValues(s)
  for(const [weather,rain,wind,haze] of [
    ['clear',0,0,0],['cloudy',0,23,94],['drizzle',16,13,67],
    ['rain',48,35,90],['storm',100,92,100],['frost',0,41,23]
  ]){
    assert.ok(setEnvironment(s,'weather',weather))
    const {air,sun,canopy}=kitchenHeat(s,[])
    assert.equal(air.intensity,rain/100)
    assert.equal(canopy.wind,wind/100)
    assert.equal(sun.haze,haze/100)
  }
  for(const [angle,x,z] of [[0,0,-1],[90,1,0],[180,0,1],[270,-1,0]]){
    assert.ok(setEnvironment(s,'bearing',angle))
    const tree=canopyWeather(s)
    assert.ok(Math.abs(tree.dx-x)<1e-12&&Math.abs(tree.dz-z)<1e-12)
  }
  assert.ok(setEnvironment(s,'wind',0))
  assert.ok(setEnvironment(s,'weather',null))
  assert.equal(canopyWeather(s).wind,0)
  assert.equal(environmentValues(s).bearing,270)
  resetEnvironment(s)
  assert.deepEqual(environmentValues(s),original)
})
