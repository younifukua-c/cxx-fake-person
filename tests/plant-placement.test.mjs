import assert from 'node:assert/strict'
import test from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {flightOf} from '../src/core/hand-state.js'
import {advanceFlights,throwStand} from '../src/core/hand-flight.js'
import {heldForPlacement,placementStand,setDown,canRetrieve,retrieve,throwHeld} from '../src/core/hand-placement.js'
import {holdPlant} from '../src/core/held-plant.js'
import {holdSupply,supplyStops} from '../src/core/held-supply.js'
import {besideCup} from '../src/core/drinking.js'
import {plantActions} from '../src/ui/plant-use.js'
import {putSupply,storageAction} from '../src/ui/supply-use.js'
import {handPlacement} from '../src/ui/hand-placement.js'

const spot={zone:'yard',x:5554,y:780,height:0}
const ready={free:()=>true,stowCamera:()=>true,work:{valid:()=>false},menu:{close(){}}}
function start(){
  const w=newHousehold(2),s=estate(w),a=w.player,p=a.person
  initLife(s,w)
  moveZone(a,'yard',[5500,780],0)
  const settle=()=>{
    for(let i=0;i<360&&(p.active||p.walking);i++)a.tick(1/60)
    assert.ok(!p.active&&!p.walking)
  }
  return {w,s,a,p,settle,held:()=>heldForPlacement(s.life,p)}
}
test('点击只吃一口，取消不结算，重新拾起和读档保留原来的份量',()=>{
  const {w,s,a,p,settle}=start(),rows={}
  assert.ok(holdPlant(s,p,{kind:'flower',height:48,id:'field'}))
  const item=p.heldPlant
  let writes=0
  plantActions(s,a,ready,()=>writes++,(id,label,run)=>rows[id]=run)
  rows.eatPlant()
  assert.equal(p.active.plantBite.id,item.id)
  a.tick(.15)
  a.stop()
  assert.equal(item.bites,0)
  rows.eatPlant()
  settle()
  rows.eatPlant()
  assert.equal(item.bites,1)
  assert.equal(item.portion,2/3)
  assert.equal(writes,1)
  plantActions(s,a,ready,()=>writes++,(id,label,run)=>rows[id]=run)
  rows.dropHeld()
  settle()
  const entry=s.life.placed[item.id]
  assert.equal(entry.item,item)
  assert.equal(writes,2)
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const actor=restoreWorld(save).player,state=save.estate,placed=state.life.placed[item.id]
  assert.ok(retrieve(state,actor.person,placed))
  assert.equal(actor.person.heldPlant.id,item.id)
  assert.equal(actor.person.heldPlant.portion,2/3)
  assert.equal(actor.person.heldPlant.toxic,item.toxic)
  assert.ok(!retrieve(state,actor.person,placed))
})
test('投掷需手动选择，途中取消保留原物，离手后落地前不可捡回',()=>{
  const {w,s,a,p,settle,held}=start()
  assert.ok(holdPlant(s,p,{kind:'grass',id:'tuft',height:23}))
  const item=p.heldPlant,expected=held()
  let rows,writes=0
  const field={pin:(_,r)=>{rows=r;return true},leaves:{aiming:()=>false}}
  const hand=handPlacement(s,{},a,ready,field,()=>writes++)
  assert.ok(hand.pin(0,0,'yard',[spot.x,spot.y]))
  assert.deepEqual(rows.map(r=>r.id),['dropHeld','throwItem'])
  assert.equal(p.heldPlant,item)
  rows[1].run()
  assert.equal(p.active.throwItem.id,item.id)
  a.tick(.12)
  a.stop()
  assert.equal(p.heldPlant,item)
  rows[1].run()
  settle()
  assert.equal(writes,1)
  assert.equal(p.heldPlant,undefined)
  const landed=s.life.placed[item.id]
  assert.equal(landed.item,item)
  assert.ok(flightOf(landed))
  assert.ok(!throwHeld(s,p,expected,spot))
  assert.ok(!canRetrieve(s.life,p,landed))
  assert.ok(!retrieve(s,p,landed))
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  assert.equal(save.estate.life.placed[item.id].item.id,item.id)
  assert.ok(!save.estate.life.keptPlant&&!flightOf(save.estate.life.placed[item.id]))
  for(let i=0;i<50;i++)advanceLife(s,w,.02)
  assert.ok(retrieve(s,p,landed))
  assert.equal(p.heldPlant,item)
})
test('超出投掷范围先走近，跨区、非法目标和过期指令不能丢失物品',()=>{
  const {s,p,a,held}=start()
  assert.ok(holdPlant(s,p,{kind:'weed',id:'tuft',height:22}))
  const far={...spot,x:5950}
  assert.ok(!throwHeld(s,p,held(),far))
  assert.ok(!throwStand(p,held(),{...spot,x:NaN}))
  assert.ok(!throwHeld(s,p,held(),{...spot,zone:'hall'}))
  assert.ok(!setDown(s,p,{kind:'plant',id:'stale'},spot))
  const stand=throwStand(p,held(),far)
  assert.ok(stand&&stand[0]<far.x-35)
  moveZone(a,'yard',stand,0)
  assert.ok(throwHeld(s,p,held(),far))
})
test('杯子扔出会洒空，不能在飞行时拾取',()=>{
  const {s,p,held}=start()
  const cup=s.life.drinking.cups[0]
  p.cupId=cup.id
  Object.assign(cup,{ml:155,place:'hand',holder:p.id,source:'well',waterKind:'raw'})
  assert.ok(throwHeld(s,p,held(),spot))
  assert.equal(cup.ml,0)
  assert.ok(cup.dirty&&!cup.source&&!cup.waterKind&&!cup.holder)
  assert.ok(!besideCup(p,cup))
  advanceFlights(s.life,1)
  assert.ok(besideCup(p,cup))
})
test('蛋和柴保持同一件，放下再捡回后到合适位置收纳才进库存',()=>{
  for(const [id,stop] of Object.entries(supplyStops)){
    const {s,a,p,held,settle}=start()
    const key=stop.kind==='wood'?'wood':'food',before=s.stock[key]
    assert.ok(holdSupply(s,p,{kind:stop.kind}))
    const item=p.heldSupply
    assert.ok(setDown(s,p,held(),spot))
    moveZone(a,'yard',placementStand(p,spot),0)
    assert.ok(retrieve(s,p,s.life.placed[item.id]))
    assert.equal(p.heldSupply,item)
    assert.equal(s.stock[key],before)
    assert.equal(storageAction(p,id).id,'storeSupply')
    assert.ok(!storageAction(p,stop.kind==='wood'?'fridge':'stove'))
    moveZone(a,stop.zone,stop.at,0)
    let saves=0
    putSupply(s,a,id,{...ready,save:()=>saves++},(at,done)=>a.go(at,done))
    settle()
    assert.equal(saves,1,id)
    assert.equal(p.heldSupply,undefined)
    assert.equal(s.stock[key],before+1)
  }
})
