import test from 'node:test'
import assert from 'node:assert/strict'
import {animal,herd,flock,setAnimal} from '../src/core/animal-needs.js'
import {advanceFeed,takeFeed,placeFeed} from '../src/core/livestock.js'
import {animalAt,penObservation} from '../src/core/pen-visit.js'
import {settlePen,fillPenWater} from '../src/core/pen-water.js'
import {waterPose} from '../src/core/pen-sips.js'
import {atPen} from '../src/core/estate-layout.js'
import {channel} from '../src/core/pen-sips.js'
import {fixtureAt} from '../src/core/farm-fixtures.js'
import {depth} from '../src/core/country-space.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'

const pen=tub=>({penWaterDay:1,penWater:{tub,tank:42,open:false}})
const tick=(life,dt)=>settlePen(life,1,450,dt)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)

test('晨饮中快进至午间，保留第二轮需求，两个槽沿同一阀供水',()=>{
  const life=pen(15)
  tick(life,2)
  const noon=dt=>settlePen(life,1,870,dt)
  noon(10)
  close(life.penWater.tub,10.5)
  for(const {id} of herd)close(animal(life,id).thirst,12.5)
  noon(11)
  close(life.penWater.tub,6)
  for(const {id} of herd)close(animal(life,id).thirst,0)
  for(const x of [30,channel.x,210]){
    const [u,v]=atPen(x,channel.z)
    const y=v-channel.level*Math.sqrt(1-depth**2)
    assert.equal(fixtureAt(u,y)?.id,'penValve')
    assert.equal(animalAt(life,u,y),undefined)
  }
})

test('入槽前不扣水，觅水时交互跟着移动，三口分结并与家庭杯具独立存读档',()=>{
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const life=Object.assign(s.life,pen(21))
  const cups=structuredClone(life.drinking)
  tick(life,3.08)
  assert.equal(life.penWater.tub,21)
  for(const bird of flock){
    const pose=waterPose(life,bird)
    const [x,y]=atPen(pose.x,pose.z)
    assert.equal(animalAt(life,x,y-bird.h*.34).id,bird.id)
    assert.equal(penObservation(life,bird.id),'drinkingNow')
  }
  tick(life,.62)
  assert.ok(animal(life,'hen1').thirst<12.5)
  assert.equal(animal(life,'hen2').thirst,12.5)
  assert.equal(animal(life,'cow').thirst,12.5)
  tick(life,.72)
  close(animal(life,'cow').thirst,25/3)
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  restoreWorld(saved)
  const back=saved.estate.life
  assert.deepEqual(back.penSips,life.penSips)
  tick(back,1.15)
  close(animal(back,'cow').thirst,12.5/3)
  tick(back,10)
  for(let i=0;i<100;i++)tick(life,.1)
  for(const a of [life,back]){
    close(a.penWater.tub,16.5)
    assert.deepEqual(a.drinking,cups)
    assert.equal(a.penSips,undefined)
    for(const {id} of herd)assert.equal(animal(a,id).thirst,0)
  }
})

test('槽底缺水时公平分配，补水后再走来，过夜只结剩余份额',()=>{
  const life=pen(2.25)
  tick(life,12)
  assert.equal(life.penWater.tub,0)
  for(const {id} of herd)close(animal(life,id).thirst,6.25)
  life.penWater.open=true
  fillPenWater(life,0,15)
  tick(life,2)
  close(life.penWater.tub,24)
  tick(life,3)
  assert.ok(life.penWater.tub<24)
  settlePen(life,2,330)
  assert.equal(life.penSips,undefined)
  close(life.penWater.tub,8.25)
  for(const {id} of herd)close(animal(life,id).thirst,0)
})

test('进食与饮水顺序发生，途中放下的干草不会提前少一口，失去的鸟不再参与',()=>{
  const life=pen(20)
  assert.ok(takeFeed(life,1,'grain')&&placeFeed(life,1,'grain'))
  tick(life,3)
  assert.equal(life.penSips,undefined)
  advanceFeed(life,18)
  tick(life,1)
  setAnimal(life,'duck1','health',0)
  assert.equal(waterPose(life,flock[3]),undefined)
  assert.ok(takeFeed(life,1,'hay')&&placeFeed(life,1,'hay'))
  advanceFeed(life,4)
  assert.equal(life.livestock.hayTime,0)
  tick(life,10)
  close(life.penWater.tub,20-4.5+.75/4)
  advanceFeed(life,16)
  assert.equal(animal(life,'cow').hunger,0)
})
