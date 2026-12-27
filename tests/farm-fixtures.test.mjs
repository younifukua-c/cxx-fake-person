import test from 'node:test'
import assert from 'node:assert/strict'
import {yard,moveZone} from '../src/core/grounds.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {depth} from '../src/core/country-space.js'
import {feedLimit} from '../src/core/livestock.js'
import {penValve,penCapacity,advancePenWater,drinkingTub,overnightUse} from '../src/core/pen-water.js'
import {atPen} from '../src/core/estate-layout.js'
import {storeSupply,supplyStops} from '../src/core/held-supply.js'
import {farmFixtures,casks,woodRack,siloHatch,fixtureAt,fixtureAction,useFixture,catchRain} from '../src/core/farm-fixtures.js'

const setup=()=>({life:{},day:1,stock:{wood:4},people:{zhou:{cleanliness:60}}})
const stand=item=>({id:'zhou',zone:'yard',x:item.stand[0],y:item.stand[1]})
test('点击水槽或阀门都要走到栏外，开关、缺水和存读档均保持真实水量',()=>{
  const s=setup(),p=stand(penValve)
  const [x,y]=atPen(drinkingTub.x,drinkingTub.z)
  assert.equal(fixtureAt(x,y-21),penValve)
  assert.equal(fixtureAction(s.life,penValve),'openValve')
  const use=(action,changes)=>useFixture(s,{...p,...changes},penValve,action)
  assert.equal(use('openValve',{walking:true}),'reach')
  assert.equal(use('openValve',{cupId:'tea'}),'free')
  assert.equal(use('openValve',{x:x-100}),'reach')
  assert.equal(use('openValve'),'flowing')
  assert.equal(use('openValve'),'reach')
  advancePenWater(s.life,0,5)
  const saved=JSON.parse(JSON.stringify(s.life))
  assert.deepEqual(saved.penWater,{tank:34,tub:23,open:true})
  s.life=saved
  assert.equal(use('shutValve'),'stopped')
  advancePenWater(s.life,0,6)
  assert.deepEqual(s.life.penWater,{tank:34,tub:23,open:false})
  assert.equal(use('openValve'),'flowing')
  advancePenWater(s.life,0,60)
  assert.deepEqual(s.life.penWater,{tank:19,tub:penCapacity.tub,open:false})
  assert.equal(use('fullTub'),'fullTub')
  s.life.penWater={tank:2,tub:0,open:true}
  advancePenWater(s.life,0,20)
  assert.deepEqual(s.life.penWater,{tank:0,tub:2,open:false})
  assert.equal(use('dryTank'),'dryTank')
  advancePenWater(s.life,1,200)
  assert.equal(s.life.penWater.tank,penCapacity.tank)
})
test('牲畜用水按过夜结算，存档中途开阀可以续流，重读水量不变',()=>{
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  advancePenWater(s.life,0,1,s.day)
  moveZone(w.player,'yard',penValve.stand,0)
  assert.equal(useFixture(s,w.player.person,penValve,'openValve'),'flowing')
  advancePenWater(s.life,0,4,s.day)
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  restoreWorld(saved)
  const {life}=saved.estate
  assert.deepEqual(life.penWater,s.life.penWater)
  advancePenWater(life,0,90,s.day)
  assert.equal(life.penWater.tub,penCapacity.tub)
  advancePenWater(life,0,1,s.day+1)
  const read=JSON.parse(JSON.stringify(life))
  advancePenWater(read,0,1,s.day+1)
  assert.equal(read.penWater.tub,penCapacity.tub-overnightUse)
})
test('正篇存档恢复雨水、柴架和手中碎谷，不重复结算',()=>{
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  catchRain(s.life,1,10)
  const use=(item,action)=>{
    moveZone(w.player,'yard',item.stand,0)
    return useFixture(s,w.player.person,item,action)
  }
  assert.equal(use(casks[0],'rinse'),'washed')
  assert.equal(use(woodRack,'stack'),'lifted')
  assert.equal(use(siloHatch,'scoop'),'free')
  moveZone(w.player,'yard',supplyStops.stores.at,0)
  assert.ok(storeSupply(s,w.player.person))
  assert.equal(use(siloHatch,'scoop'),'scooped')
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const restored=restoreWorld(saved),next=saved.estate
  assert.equal(next.life.porchBundles,2)
  assert.equal(next.stock.wood,s.stock.wood)
  assert.deepEqual(next.life.caskLitres,s.life.caskLitres)
  assert.equal(next.life.livestock.stock.grain,feedLimit-1)
  assert.equal(restored.player.person.feedCarry,'grain')
  assert.equal(useFixture(next,restored.player.person,siloHatch,'pour'),'returned')
  assert.equal(next.life.livestock.stock.grain,feedLimit)
})
test('每一处檐下物件的投影、可走点与身形错开',()=>{
  for(const item of farmFixtures){
    assert.equal(fixtureAt(item.x,item.y-item.height*Math.sqrt(1-depth**2)),item)
    assert.equal(yard.walkable(item.stand),true,item.id)
    assert.ok(Math.abs(item.stand[0]-item.x)>35)
  }
  assert.equal(fixtureAt(800,233-130),undefined)
})
test('雨水按桶收集，冲手消耗真实存量，离开、占手或读档不会补满',()=>{
  const s=setup(),a=casks[0],p=stand(a)
  assert.equal(fixtureAction(s.life,a),'dry')
  catchRain(s.life,0,60)
  assert.equal(useFixture(s,p,a,'dry'),'dry')
  catchRain(s.life,1,15)
  const initial=s.life.caskLitres[a.id]
  for(const status of [{walking:true},{active:{}},{x:0},{cupId:'cup'},{zone:'hall'}]){
    useFixture(s,{...p,...status},a,'rinse')
    assert.equal(s.life.caskLitres[a.id],initial)
  }
  assert.equal(useFixture(s,p,a,'rinse'),'washed')
  const next=JSON.parse(JSON.stringify(s))
  assert.equal(next.life.caskLitres[a.id],initial-1.5)
  assert.equal(next.life.caskLitres.barnWater,initial)
  assert.equal(next.people.zhou.cleanliness,72)
  catchRain(next.life,1,500)
  assert.equal(next.life.caskLitres[a.id],120)
})
test('筒仓与饲料袋共用存量，重复回调、拿着干草和错层不能领第二份',()=>{
  const s=setup(),p=stand(siloHatch)
  const use=key=>useFixture(s,p,siloHatch,key)
  p.onLoft=true
  assert.equal(use('scoop'),'reach')
  p.onLoft=false
  p.feedCarry='hay'
  assert.equal(use('scoop'),'free')
  p.feedCarry=null
  assert.equal(use('scoop'),'scooped')
  assert.equal(use('scoop'),'reach')
  assert.equal(p.feedCarry,'grain')
  assert.equal(s.life.livestock.stock.grain,feedLimit-1)
  assert.equal(use('pour'),'returned')
  assert.equal(use('pour'),'reach')
  assert.equal(s.life.livestock.stock.grain,feedLimit)
  s.life.livestock.stock.grain=0
  assert.equal(use('scoop'),'empty')
})
test('檐下柴架取空后不再产柴，旧档有初始余量',()=>{
  const s=setup()
  for(let i=0;i<3;i++){
    const p=stand(woodRack)
    assert.equal(useFixture(s,p,woodRack,'stack'),'lifted')
    assert.equal(s.stock.wood,4+i)
    assert.equal(p.heldSupply.kind,'wood')
    assert.equal(storeSupply(s,p),false)
    ;[p.x,p.y]=supplyStops.stores.at
    assert.ok(storeSupply(s,p))
  }
  assert.equal(fixtureAction(s.life,woodRack),'bare')
  assert.equal(useFixture(s,stand(woodRack),woodRack,'bare'),'bare')
  assert.equal(s.stock.wood,7)
})
