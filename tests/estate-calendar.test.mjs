import assert from 'node:assert/strict'
import {test} from 'node:test'
import {daysPerYear,ageYears} from '../src/core/aging.js'
import {dateOn,estateYear,seasonOf} from '../src/core/estate-calendar.js'
import {newHousehold} from '../src/core/household.js'
import {estate,dawn} from '../src/core/estate.js'
import {initLife,newMorning} from '../src/core/daily-life.js'
import {climate,setSeason,kitchenHeat} from '../src/core/temperature.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {setEnvironment,resetEnvironment} from '../src/core/environment-preview.js'
import {forecast} from '../src/core/weather.js'

function household(day=1){
  const w=newHousehold(0),s=estate(w)
  s.day=day
  initLife(s,w)
  return {s,w}
}
const save=({s,w})=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))

test('ten 365-day years have complete months, four seasons and no leap-year drift',()=>{
  const {s}=household()
  const dates=new Set(),totals={}
  for(let d=1;d<=daysPerYear;d++){
    const {month,date,season}=dateOn(d)
    dates.add(month+'/'+date)
    totals[season]=(totals[season]??0)+1
    for(let year=0;year<10;year++){
      s.day=year*daysPerYear+d
      assert.equal(estateYear(s.day),year+1)
      assert.equal(dateOn(s.day),dateOn(d))
      assert.equal(climate(s,720).season,season)
    }
  }
  assert.equal(dates.size,365)
  assert.ok(dates.has('2/28')&&!dates.has('2/29'))
  assert.deepEqual(totals,{autumn:91,winter:90,spring:92,summer:92})
  assert.deepEqual([1,90,180,270,365,3650].map(d=>dateOn(d).season),
    ['autumn','winter','spring','summer','autumn','autumn'])
})

test('same clear noon changes gradually across season and year boundaries',()=>{
  const {s}=household()
  s.weather={id:'clear'}
  s.minute=720
  const days=[]
  for(s.day=1;s.day<=366;s.day++){
    const {air,sun}=kitchenHeat(s,[])
    const prior=days.at(-1)
    if(prior){
      assert.ok(Math.abs(air.yard-prior.yard)<.4)
      assert.ok(Math.abs(air.humidity-prior.humidity)<.003)
      assert.ok(Math.abs(sun.y-prior.elevation)<.012)
    }
    days.push({...air,elevation:sun.y})
  }
  assert.deepEqual(days[0],days[365])
  const [autumn,winter,spring,summer]=[0,89,179,269].map(i=>days[i])
  assert.ok(winter.yard<autumn.yard&&winter.yard<spring.yard&&spring.yard<summer.yard)
  assert.ok(winter.humidity>summer.humidity&&summer.elevation>winter.elevation)
  assert.equal(new Set([autumn,winter,spring,summer].map(a=>a.humidity)).size,4)
})

test('dawn changes the crown once, aging follows the October anniversary and reload keeps the same cycle',()=>{
  for(const [day,month,season] of [[61,12,'winter'],[92,1,'winter'],[151,3,'spring'],
    [243,6,'summer'],[335,9,'autumn'],[365,10,'autumn']]){
    const run=household(day),{s,w}=run
    dawn(s)
    newMorning(s,w)
    assert.equal(s.life.season,season)
    assert.equal(dateOn(s.day).month,month)
    assert.equal(dateOn(s.day).date,1)
    assert.equal(ageYears(w.player.person),20+day/daysPerYear)
    const copy=save(run),before=structuredClone(copy.estate.life.canopy)
    restoreWorld(copy)
    assert.equal(copy.estate.life.season,season)
    assert.deepEqual(copy.estate.life.canopy,before)
    if(season!==dateOn(day).season)assert.equal(before.season,season)
  }
})

test('legacy saves distinguish a deliberate seasonal pin from the implicit autumn default',()=>{
  const run=household(),automatic=save(run),pinned=save(run)
  for(const copy of [automatic,pinned]){
    copy.estate.day=90
    delete copy.estate.life.followCalendar
    delete copy.estate.life.season
  }
  pinned.estate.life.season='summer'
  restoreWorld(automatic)
  restoreWorld(pinned)
  assert.equal(climate(automatic.estate).season,'winter')
  const s=pinned.estate
  assert.equal(climate(s).season,'summer')
  const fixed=structuredClone(s.life)
  setEnvironment(s,'season','spring')
  assert.equal(climate(s).season,'spring')
  resetEnvironment(s)
  assert.deepEqual(s.life,fixed)
  assert.equal(setSeason(s,'auto'),true)
  assert.equal(seasonOf(s),'winter')
  assert.equal(setSeason(s,'auto'),false)
  assert.equal(setSeason(s,'winter'),true)
  s.day=270
  assert.equal(seasonOf(s),'winter')
  assert.equal(setSeason(s,'auto'),true)
  assert.equal(seasonOf(s),'summer')
})

test('rain damage from an implicit first autumn survives the old save migration',()=>{
  const copy=save(household())
  const life=copy.estate.life
  delete life.followCalendar
  delete life.season
  life.washedLeaves={loss:.12}
  restoreWorld(copy)
  assert.equal(life.washedLeaves.season,'autumn')
  assert.ok(kitchenHeat(copy.estate,[]).canopy.loss>=.12)
})

test('warm months skip freezing hazards without re-rolling the seeded deck',()=>{
  for(let seed=0;seed<4;seed++){
    const events=new Set()
    for(let day=2;day<=3650;day+=2){
      const {month}=dateOn(day)
      const event=forecast({day,seed})
      if(month>=5&&month<=9)assert.notEqual(event?.id,'frost')
      if(event)events.add(event.id)
      assert.deepEqual(event,forecast({day,seed,life:{season:'winter'}}))
    }
    assert.deepEqual([...events].sort(),['flood','frost','leak'])
  }
})
