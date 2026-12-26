import test from 'node:test'
import assert from 'node:assert/strict'
import {animal,alive,herd,setAnimal,hasHens} from '../src/core/animal-needs.js'
import {feedStatus,takeFeed,placeFeed,advanceFeed,scattered,kernels,flock} from '../src/core/livestock.js'
import {advancePenWater,penCapacity,overnightUse,settlePen} from '../src/core/pen-water.js'
import {parameterRows,editParameter} from '../src/core/estate-controls.js'
import {animalAt,penObservation} from '../src/core/pen-visit.js'
import {poultryPose,dairyPen} from '../src/core/livestock.js'
import {atPen} from '../src/core/estate-layout.js'

const stable=tub=>({penWaterDay:1,penWater:{tub,tank:42,open:false}})
test('animal interaction follows each moving breast, spares the trough and omits dead subjects',()=>{
  const life=stable(0)
  for(const grainTime of [null,3.2,8]){
    life.livestock={grainTime}
    for(const b of flock){
      const pose=poultryPose(b,grainTime)
      const [x,y]=atPen(pose.x,pose.z)
      assert.equal(animalAt(life,x,y-b.h*.46).id,b.id)
    }
    const [x,y]=atPen(160,-24)
    assert.equal(animalAt(life,x,y-24),undefined)
  }
  const [x,y]=atPen(dairyPen.x,dairyPen.z)
  assert.equal(animalAt(life,x,y-90).food,'hay')
  setAnimal(life,'cow','health',0)
  assert.equal(animalAt(life,x,y-90),undefined)
})
test('player observations use symptoms and the feed kind, never private parameter values',()=>{
  const life=stable(0)
  assert.equal(penObservation(life,'hen1'),'settledAnimal')
  setAnimal(life,'hen1','hunger',88)
  assert.equal(penObservation(life,'hen1'),'needgrain')
  setAnimal(life,'hen1','thirst',90)
  assert.equal(penObservation(life,'hen1'),'needsWater')
  setAnimal(life,'cow','hunger',88)
  assert.equal(penObservation(life,'cow'),'needstraw')
  serve(life,'hay')
  assert.equal(penObservation(life,'cow'),'feedingNow')
})
const dawn=(life,day)=>advancePenWater(life,0,1,day)
function serve(life,food){
  assert.ok(takeFeed(life,1,food))
  assert.ok(placeFeed(life,1,food))
}

test('three daytime rounds, reload and overnight debit exactly the same water as a skipped day',()=>{
  const home=stable(38),away=stable(38)
  settlePen(home,1,450)
  assert.equal(home.penWater.tub,38-overnightUse/4)
  assert.equal(animal(home,'cow').hunger,40)
  const back=structuredClone(home)
  for(const minute of [450,310,735,900,1050,1050,1300])settlePen(back,1,minute)
  assert.equal(back.penWater.tub,38-overnightUse*.75)
  settlePen(back,2,330)
  settlePen(away,2,330)
  assert.deepEqual(back,away)
})

test('the same shared trough rations all animals fairly and a late refill reaches them',()=>{
  const life=stable(overnightUse/2)
  dawn(life,2)
  for(const a of herd)assert.equal(animal(life,a.id).thirst,25)
  assert.equal(life.penWater.tub,0)
  const save=structuredClone(life)
  dawn(life,2)
  assert.deepEqual(life,save)
  life.penWater.open=true
  advancePenWater(life,0,10,2)
  assert.equal(life.penWater.tub,16-overnightUse/2)
  for(const a of herd)assert.equal(animal(life,a.id).thirst,0)
})

test('long absence matches consecutive dawns, deficits are survivable at first and death is final',()=>{
  const life=stable(0),copy=structuredClone(life)
  dawn(life,2)
  assert.ok(alive(life,'cow'))
  dawn(life,3)
  assert.ok(animal(life,'cow').health<100)
  const rescued=structuredClone(life)
  rescued.penWater.tub=38
  dawn(rescued,3)
  assert.equal(rescued.penWater.tub,2)
  rescued.penWater.open=true
  advancePenWater(rescued,0,15,3)
  serve(rescued,'hay')
  advanceFeed(rescued,30)
  serve(rescued,'hay')
  advanceFeed(rescued,30)
  dawn(rescued,4)
  assert.ok(animal(rescued,'cow').health>animal(life,'cow').health)
  for(let day=4;day<=8;day++)dawn(life,day)
  dawn(copy,8)
  assert.deepEqual(life,copy)
  assert.equal(hasHens(life),false)
  life.penWater.tub=12
  dawn(life,9)
  assert.equal(life.penWater.tub,12)
  assert.ok(takeFeed(life,9,'hay'))
  assert.equal(placeFeed(life,9,'hay'),false)
  assert.equal(feedStatus(life,9).held,'hay')
  assert.equal(alive(life,'cow'),false)
})

test('one peck changes only the bird at contact, and hay and grain survive save boundaries',()=>{
  const life=stable(0)
  serve(life,'grain')
  serve(life,'hay')
  const first=kernels.at(-1),id=flock[first.bird].id
  advanceFeed(life,first.time-.001)
  assert.equal(animal(life,id).hunger,32)
  advanceFeed(life,.002)
  assert.ok(animal(life,id).hunger<32)
  for(const b of flock)if(b.id!==id)assert.equal(animal(life,b.id).hunger,32)
  const save=JSON.parse(JSON.stringify(life))
  advanceFeed(life,60)
  for(let i=0;i<200;i++)advanceFeed(save,.1)
  assert.deepEqual(life.animals,save.animals)
  for(const a of herd)assert.equal(animal(life,a.id).hunger,0)
})

test('a lost bird takes no water, grain or animation slots',()=>{
  const life=stable(38)
  setAnimal(life,'hen1','health',0)
  dawn(life,2)
  assert.equal(life.penWater.tub,38-overnightUse+.5)
  serve(life,'grain')
  assert.equal(scattered(life).length,kernels.length-flock[0].count)
  assert.ok(scattered(life).every(k=>k.bird!==0))
  advanceFeed(life,30)
  assert.equal(animal(life,'hen1').hunger,32)
})

test('parameter panel reads a legacy save without mutation and never writes arbitrary stock',()=>{
  const s={life:{},stock:{},day:1}
  const before=structuredClone(s)
  const rows=parameterRows(s,null,[],'stock')
  assert.equal(rows.filter(r=>r.key.startsWith('animal:')).length,herd.length*3)
  assert.deepEqual(s,before)
  const set=(key,value)=>editParameter(s,null,[],'stock',key,value)
  assert.ok(set('pen:tub',999))
  assert.equal(s.life.penWater.tub,penCapacity.tub)
  assert.ok(set('animal:duck2:health',67))
  assert.equal(animal(s.life,'duck2').health,67)
  assert.equal(set('animal:duck9:health',27),false)
  assert.equal(set('pen:tank',NaN),false)
  assert.deepEqual(s.stock,{})
})
