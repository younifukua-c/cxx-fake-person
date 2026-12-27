import {test} from 'node:test'
import assert from 'node:assert/strict'
import {homeWeather,covered,takeHomeItem,handleGear} from '../src/core/home-gear.js'
import {gearHeight} from '../src/core/coat-hooks.js'
import {releasePlant} from '../src/core/held-plant.js'
import {lightWanted} from '../src/core/lamp-use.js'
import {newHousehold} from '../src/core/household.js'
import {areas,moveZone} from '../src/core/grounds.js'
import {atBarn,atPen} from '../src/core/estate-layout.js'
import {depth} from '../src/core/country-space.js'
import {wildflowers,flowerState} from '../src/core/wildflowers.js'
import {initLife} from '../src/core/daily-life.js'
import {estate} from '../src/core/estate.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {rainfallAt} from '../src/core/rain-cycle.js'

function start(){
  const world=newHousehold(3),s=estate(world)
  initLife(s,world)
  homeWeather(s,world.all,0)
  return {s,world,p:world.player.person,life:s.life}
}
function stepTo(world,item){
  moveZone(world.player,item.zone,areas[item.zone].nearest([item.x,item.y]),.3)
}
test('showers respect the clock and shelter, drench cloth slowly, and leave wet ground behind',()=>{
  const {s,world,p}=start()
  assert.equal(s.minute,540)
  assert.equal(rainfallAt(s),0)
  s.minute=1247
  const evening=rainfallAt(s)
  assert.ok(evening>.2&&evening<.4)
  assert.equal(rainfallAt(s,990),0)
  assert.equal(rainfallAt(s,1305),0)
  for(const [x,y] of [[431,385],atBarn(44,-58),atPen(-98,-132)])assert.ok(covered({zone:'yard',x,y}))
  moveZone(world.player,'yard',[315,605],0)
  homeWeather(s,world.all,43)
  assert.ok(p.clothing.surface>.1&&p.clothing.lining>0)
  const water=s.life.soilWater
  s.minute=1310
  assert.equal(homeWeather(s,world.all,1),0)
  assert.ok(s.life.soilWater<water&&s.life.soilWater>.9*water)
  assert.equal(p.rainExposure,0)
  homeWeather(s,world.all,440)
  assert.ok(p.clothing.lining<.005)
})
test('a flower has to be reached, cannot be collected twice and returns after two dawns',()=>{
  const {s,world,p,life}=start()
  for(const flower of wildflowers){
    const item={...flower,zone:'yard',kind:'flower'}
    assert.equal(takeHomeItem(s,p,item),false)
    stepTo(world,item)
    assert.ok(takeHomeItem(s,p,item),item.id+' '+[p.x,p.y])
    assert.equal(takeHomeItem(s,p,item),false)
    assert.equal(flowerState(life,item.id),'picked')
    assert.equal(p.houseCarry,'plant')
    assert.equal(releasePlant(s,p).sourceId,item.id)
  }
  assert.equal(Object.values(life.cutFlowers).reduce((a,b)=>a+b),wildflowers.length)
  s.day+=2
  s.weather={id:'flood'}
  s.minute=643
  assert.ok(homeWeather(s,world.all,1)>.78)
  const damaged=wildflowers.filter(f=>flowerState(life,f.id)==='broken')
  assert.ok(damaged.length>0&&damaged.length<wildflowers.length)
  homeWeather(s,world.all,1)
  assert.equal(Object.keys(life.wildflowers).length,damaged.length)
  s.day+=3
  s.weather={id:'clear'}
  homeWeather(s,world.all,1)
  assert.deepEqual(life.wildflowers,{})
})
test('gear requires an approach, is exclusive in hand, and keeps its actual drop location through restore',()=>{
  const {s,world,p,life}=start()
  for(const item of Object.values(life.gear)){
    assert.ok(gearHeight(item.id,true)>gearHeight(item.id,false))
    assert.equal(takeHomeItem(s,p,item),false)
    stepTo(world,item)
    assert.ok(takeHomeItem(s,p,item),item.id)
    assert.equal(takeHomeItem(s,p,item),false)
    moveZone(world.player,'hall',[1020,674],0)
  }
  assert.equal(handleGear(life,p,'umbrella'),false)
  moveZone(world.player,'yard',[315,605],0)
  assert.ok(handleGear(life,p,'umbrella'))
  homeWeather(s,world.all,12)
  assert.ok(p.rainExposure<.01)
  assert.ok(handleGear(life,p,'flashlight'))
  assert.equal(life.gear.umbrella.on,false)
  assert.equal(handleGear(life,p,'flashlight',true,[1234,56]),false)
  const at=areas.yard.nearest([p.x+38,p.y+depth*40])
  assert.ok(handleGear(life,p,'flashlight',true,at))
  const save=JSON.parse(JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{})))
  const restored=restoreWorld(save)
  homeWeather(save.estate,restored.all,0)
  const item=save.estate.life.gear.flashlight
  assert.deepEqual([item.zone,item.x,item.y,item.held,item.on,item.hanging],['yard',...at,false,false,false])
  assert.ok(takeHomeItem(save.estate,restored.player.person,item))
})
test('passing a fixture does not turn it on and deliberate switches survive the operator leaving',()=>{
  const {s,p,life}=start()
  const bulb={zone:'hall',x:p.x,y:p.y,kind:'light',reach:125,id:'test',on:false}
  assert.equal(lightWanted(bulb,life,[p],.8),false)
  assert.equal(lightWanted(bulb,life,[p],.41),false)
  assert.equal(lightWanted(bulb,life,[],.8),false)
  assert.equal(lightWanted({...bulb,candle:true},life,[p],.8),false)
  assert.equal(takeHomeItem(s,p,{...bulb,x:p.x-200}),false)
  assert.ok(takeHomeItem(s,p,bulb))
  assert.equal(lightWanted(bulb,life,[],.41),true)
  assert.ok(takeHomeItem(s,p,bulb))
  assert.equal(lightWanted(bulb,life,[p],.8),false)
})
