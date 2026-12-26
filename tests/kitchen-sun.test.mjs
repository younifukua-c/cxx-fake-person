import test from 'node:test'
import assert from 'node:assert/strict'
import {daylight} from '../src/core/sunlight.js'
import {climate,kitchenHeat} from '../src/core/temperature.js'
import {hoodStand,hoodState,setHood} from '../src/core/range-hood.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {season,jarsLeft,rackAt,spices} from '../src/core/seasoning.js'
import {kitchenLayout,kitchenStations} from '../src/core/kitchen-layout.js'
import {level,target} from '../src/core/room.js'
import {placePoint} from '../src/core/interaction-range.js'
import {moveZone} from '../src/core/grounds.js'

test('working sides of the sink, cold store and chopping board each have a reachable stop',()=>{
  for(const [id,{icon,at}] of Object.entries(kitchenStations)){
    assert.equal(target(...icon.slice(2))[0],id)
    assert.deepEqual(placePoint(id),at)
    assert.ok(level.walkable(at),id)
  }
})

test('厨师占用正面时改从侧面按开关，读档保留风速和手动灶灯',()=>{
  const w=newHousehold(3),s=estate(w),p=w.player.person
  initLife(s,w)
  assert.deepEqual(hoodState(s.life,true),{speed:0,light:true})
  assert.equal(setHood(s.life,p,'high'),'away')
  moveZone(w.people.mom,'hall',kitchenLayout.stir,0)
  const side=hoodStand(w)
  assert.ok(side&&level.walkable(side))
  assert.notDeepEqual(side,kitchenStations.hood.at)
  moveZone(w.player,'hall',side,0)
  assert.equal(setHood(s.life,{...p,cupId:'cup'},'high'),'hands')
  assert.equal(setHood(s.life,p,'high'),undefined)
  assert.equal(setHood(s.life,p,'dark'),undefined)
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const resumed=restoreWorld(save),next=save.estate
  assert.equal(kitchenHeat(next,resumed.all).extraction,2)
  assert.deepEqual(hoodState(next.life,true),{speed:2,light:false})
  assert.equal(setHood(next.life,resumed.player.person,'auto'),undefined)
  assert.equal(hoodState(next.life,true).light,true)
  assert.equal(hoodState(next.life,false).light,false)
  assert.equal(setHood(next.life,resumed.player.person,'off'),undefined)
  assert.equal(kitchenHeat(next,resumed.all).extraction,0)
})

test('the sun crosses the house, rain suppresses the beam, night leaves no solar wash',()=>{
  const s={seed:4,day:2,weather:{id:'clear'}}
  function at(minute,id='clear'){
    s.minute=minute;s.weather.id=id
    return daylight(s,climate(s))
  }
  assert.ok(at(500).x>0&&at(960).x<0)
  assert.ok(at(720).y>at(540).y)
  assert.equal(at(720).direct,1)
  assert.equal(at(720,'flood').direct,0)
  assert.ok(at(720,'flood').haze>0)
  assert.equal(at(1439).level,0)
  assert.equal(at(135).direct,0)
})
test('all six jars move between shelf and pouch and season a real pot once per dish',()=>{
  const w=newHousehold(3),s=estate(w),p=w.player.person
  initLife(s,w)
  const meal=s.life.plan.meals[0]
  meal.began=s.minute
  assert.ok(level.walkable(rackAt))
  for(const id of spices){
    assert.equal(season(s,p,'take',id),'away')
    moveZone(w.player,'hall',rackAt,0)
    assert.equal(season(s,p,'take',id),undefined)
    assert.equal(season(s,p,'take',id),'missing')
    const before=jarsLeft(s.life,id)
    moveZone(w.player,'hall',kitchenLayout.stir,0)
    assert.equal(season(s,p,'add',id),undefined)
    assert.equal(season(s,p,'add',id),'enough')
    assert.equal(jarsLeft(s.life,id),before-1)
    moveZone(w.player,'hall',rackAt,0)
    assert.equal(season(s,p,'return',id),undefined)
    moveZone(w.player,'hall',[1020,674],0)
  }
  assert.deepEqual(meal.seasonings,spices)
  assert.equal(s.life.pantry.held,null)
})
