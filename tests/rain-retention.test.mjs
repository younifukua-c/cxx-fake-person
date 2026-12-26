import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {homeWeather} from '../src/core/home-gear.js'
import {setEnvironment} from '../src/core/environment-preview.js'
import {canopyWeather,changeCanopySeason} from '../src/core/canopy-weather.js'

registerHooks({resolve:(id,context,next)=>next(id==='/three/three.module.js'?'three':id,context)})
const {rainStrikes,bendAt}=await import('../src/render/rain-strikes.js')
const {surface}=await import('../src/render/rain-columns.js')
const field=()=>({seed:2,minute:790,day:1,life:{season:'summer'}})
function simulate(s,amount,seconds){
  assert.ok(setEnvironment(s,'rain',amount))
  for(let i=0;i<seconds*20;i++)homeWeather(s,[],.05)
  return s.life
}

test('积水和雨压分别衰减，雨停后先抬起，水珠还会留下',()=>{
  const s=field(),gentle=simulate(field(),15,15)
  const life=simulate(s,100,15)
  const before=life.leafWater
  assert.ok(before>.9&&gentle.leafWater<.21)
  assert.ok(life.leafPressure>.99&&gentle.leafPressure<.025)
  simulate(s,0,4)
  assert.ok(life.leafWater<before&&life.leafWater>before*.92&&life.leafPressure<.05)
  const resumed=structuredClone(s)
  simulate(resumed,0,50)
  assert.ok(resumed.life.leafWater>.3&&resumed.life.leafWater<.42)
  simulate(s,0,390)
  assert.equal(life.leafWater,0)
})

test('一阵小雨不冲掉整片叶子，持续急雨少量落叶，换季按新周期生长',()=>{
  const s=field(),l=simulate(s,40,32)
  assert.equal(l.washedLeaves,undefined)
  simulate(s,100,4)
  assert.equal(l.washedLeaves,undefined)
  const prior=canopyWeather(s).loss
  simulate(s,100,32)
  assert.ok(l.washedLeaves.loss>0&&l.washedLeaves.loss<=.045)
  assert.ok(canopyWeather(s).loss>prior)
  const loss=l.washedLeaves.loss
  simulate(s,0,12)
  assert.equal(l.washedLeaves.loss,loss)
  changeCanopySeason(s,'autumn')
  assert.equal(l.washedLeaves,undefined)
})

test('连续命中叠在上一次剩余弯曲之上，无上弹，屋顶挡雨和跨区不串击',()=>{
  const column={rays:{array:[3,3,0,8]},landings:{array:[0,surface.leaf]},slope:0}
  const hits=rainStrikes(column),pressure=hits.pressure.image.data
  hits.update(1,1,1)
  const peak=pressure[1]
  assert.ok(peak>.8&&peak<1)
  hits.update(1.125,1,1)
  assert.ok(pressure[1]>peak&&pressure[0]>0&&pressure[0]<peak)
  assert.ok(Math.abs(bendAt(0,peak,.125)-pressure[0])<.0001)
  let last=pressure[1]
  for(let i=1;i<100;i++){
    const current=bendAt(pressure[0],pressure[1],.064+i*.05)
    assert.ok(current>=0&&current<=last)
    last=current
  }
  column.landings.array[1]=surface.roof
  hits.update(1.25,1)
  assert.equal(hits.texture.image.data[3],1.125)
  hits.update(1.375,0)
  assert.equal(hits.recent.value,1)
  column.landings.array[1]=surface.leaf
  column.rays.array[0]=18
  hits.update(1.5,1,.1)
  assert.ok(pressure[0]===0&&pressure[1]<.03)
  hits.update(6,0)
  assert.equal(hits.recent.value,0)
})
