import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {requestWash,leaveQueue} from '../src/core/washroom.js'
import {doses,washAtBasin} from '../src/core/bath-care.js'
import {moveZone,sites,siteAt} from '../src/core/grounds.js'
import {bathroomEntry as entry} from '../src/core/estate-layout.js'
import {familyBasinStation,bathFixtureAt,bathFixtures} from '../src/core/wash-layout.js'
import {level,target} from '../src/core/room.js'
import {placePoint} from '../src/core/interaction-range.js'
import {placeOptions} from '../src/ui/place-options.js'
import {browsingPoint,useCare} from '../src/ui/bath.js'

function home(){
  const w=newHousehold(3),s=estate(w),p=w.player.person
  initLife(s,w)
  moveZone(w.player,'hall',entry.at,1)
  return {s,w,p}
}
const step=(s,w,n)=>{for(let i=0;i<n;i++){
  advance(s,.1/18);advanceLife(s,w,.1);w.tick(.1)
}}
const options=(s,p)=>placeOptions('bathTub',s.life,p,{})

test('洗手台和浴缸各有可点击位置，用品操作共享卫生间队列',()=>{
  const {s,w,p}=home()
  for(const [id,{icon,at}] of Object.entries(bathFixtures)){
    const mark=icon.slice(2)
    assert.equal(siteAt('hall',...mark),'indoor')
    assert.equal(bathFixtureAt(...mark),id)
    assert.deepEqual(level.route(entry.at,placePoint(id)).at(-1),at)
  }
  assert.equal(bathFixtureAt(...entry.iconAt),'indoor')
  assert.equal(browsingPoint('bathTub',s.life.plan),'bathTub')
  assert.deepEqual(placeOptions('bathVanity',s.life,p,{}).map(r=>r.id),['wash','mirror'])
  assert.deepEqual(options(s,p).map(r=>r.id),['care-rinse','care-hair','care-bathe','care-full'])
  assert.deepEqual(placeOptions('indoor',s.life,p,{}).map(r=>r.id),['use'])
  for(const [id,mode] of [['shampoo','hair'],['gel','bathe']]){
    assert.deepEqual(placeOptions(id,s.life,p,{}).map(r=>r.id),['care-'+mode,'care-full'])
    assert.equal(browsingPoint(id,{indoorQueue:['mom']}),'indoor')
    assert.ok(useCare(s,w,id,'care-'+mode,{stowCamera:()=>true},null,
      (site,action)=>requestWash(s,p.id,site==='indoor',action)))
    assert.equal(s.life.plan.purpose[p.id],mode)
    leaveQueue(s.life.plan,p.id)
    assert.equal(s.life.toiletries,undefined)
  }
  assert.ok(useCare(s,w,'bathTub','care-hair',{stowCamera:()=>true},null,
    (id,mode)=>requestWash(s,p.id,id==='indoor',mode)))
  assert.ok(!requestWash(s,p.id,true,'wash'))
  assert.equal(browsingPoint('bathVanity',s.life.plan),'indoor')
  step(s,w,160)
  assert.equal(s.life.toiletries.shampoo,31)
  assert.equal(doses(s.life,'gel'),40)
})

test('走到浴缸旁才开始洗浴，排队取消不扣用品，洗浴读档仅结算一次',()=>{
  const {s,w,p}=home()
  assert.equal(siteAt('hall',1460,427),'indoor')
  assert.equal(siteAt('hall',...sites.indoor.iconAt),'indoor')
  assert.equal(placeOptions('bathVanity',s.life,p,{}).filter(row=>row.id==='mirror').length,1)
  assert.ok(!requestWash(s,p.id,false,'full'))
  assert.ok(!requestWash(s,p.id,true,'unknown'))
  assert.ok(requestWash(s,p.id,true,'hair'))
  assert.ok(leaveQueue(s.life.plan,p.id))
  assert.ok(!s.life.toiletries)
  const trigger=(id,mode)=>requestWash(s,p.id,id==='indoor',mode)
  assert.ok(useCare(s,w,'indoor','care-full',{stowCamera:()=>true},null,trigger))
  assert.ok(!requestWash(s,p.id,true,'full'))
  step(s,w,2)
  assert.ok(p.walking&&!p.private)
  step(s,w,39)
  assert.ok(p.private)
  assert.deepEqual([p.x,p.y],entry.tub)
  assert.equal(s.life.toiletries,undefined)
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const next=restoreWorld(saved),after=saved.estate
  step(after,next,200)
  assert.ok(!next.player.person.private)
  const {plan,cues}=after.life
  assert.equal(plan.indoor,null)
  assert.equal(plan.hygiene[p.id].bath,plan.hygiene[p.id].hair)
  assert.ok(plan.hygiene[p.id].bath>0&&!plan.hygiene[p.id].toilet)
  assert.ok(!cues.some(event=>event.type==='flush'))
  assert.deepEqual(after.life.toiletries,{shampoo:doses(s.life,'shampoo')-1,gel:doses(s.life,'gel')-1})
})

test('用品不足禁用对应动作，清水和剩余品种正常可用',()=>{
  const {s,w,p}=home()
  s.life.toiletries={shampoo:0,gel:1}
  assert.deepEqual(options(s,p).filter(r=>r.blocked).map(r=>r.id),['care-hair','care-full'])
  assert.ok(!requestWash(s,p.id,true,'full'))
  assert.ok(requestWash(s,p.id,true,'bathe'))
  step(s,w,165)
  assert.deepEqual(s.life.toiletries,{shampoo:0,gel:0})
  assert.ok(!s.life.plan.hygiene[p.id].hair)
  assert.deepEqual(options(s,p).filter(r=>!r.blocked).map(r=>r.id),['care-rinse'])
  assert.ok(requestWash(s,p.id,true,'rinse'))
  step(s,w,80)
  assert.deepEqual(s.life.toiletries,{shampoo:0,gel:0})
})

test('水槽保留杯具入口，主卧另有洗脸。到位空手才洗，中断不结算',t=>{
  const {s,w,p}=home()
  const controls={water:{options:key=>[{id:key}]}}
  assert.deepEqual(placeOptions('basin',s.life,p,controls).map(r=>r.id),['care-hands','basin'])
  assert.deepEqual(placeOptions('familyBasin',s.life,p,controls).map(r=>r.id),['care-hands','care-face','familyBasin'])
  assert.deepEqual(placeOptions('bathVanity',s.life,p,controls).map(r=>r.id),['wash','bathVanity','mirror'])
  assert.equal(target(...familyBasinStation.icon.slice(2))[0],'familyBasin')
  assert.ok(!washAtBasin(s,p,'basin','hands'))
  const prior=globalThis.document
  globalThis.document={getElementById:()=>({})}
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior})
  t.mock.method(globalThis,'setTimeout',()=>{})
  let saves=0
  for(const [id,mode] of [['basin','hands'],['familyBasin','face']]){
    const at=placePoint(id)
    assert.deepEqual(level.route([p.x,p.y],at).at(-1),at)
    moveZone(w.player,'hall',at,1)
    p.cupId='cup1'
    assert.ok(!washAtBasin(s,p,id,mode))
    p.cupId=null
    const run=()=>useCare(s,w,id,'care-'+mode,{stowCamera:()=>true,save:()=>saves++},(_,then)=>then())
    run()
    step(s,w,3)
    assert.equal(p.active.washing,id)
    w.player.stop()
    step(s,w,65)
    assert.notEqual(s.life.plan.hygiene?.[p.id]?.basin,id)
    run()
    step(s,w,65)
    assert.equal(s.life.plan.hygiene[p.id].basin,id)
  }
  assert.equal(saves,2)
})
