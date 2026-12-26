import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {cleaningRack,housekeeping} from '../src/core/housekeeping.js'
import {alreadyClean,changeCleaner,finishFloor,heldCleaner} from '../src/core/floor-care.js'
import {handsBusy} from '../src/core/drinking.js'
import {bedroomMenu} from '../src/ui/bedroom.js'
import {pocketActions} from '../src/ui/house-items.js'

function home(id){
  const w=newHousehold(2),s=estate(w),p=w.player.person
  initLife(s,w)
  moveZone(w.player,'hall',cleaningRack[id].stand,0)
  return {s,w,p}
}

test('工具架拿取、打扫、归还都在完成动作后结算，读档保留手中工具',t=>{
  globalThis.document={getElementById:()=>({})}
  t.after(()=>delete globalThis.document)
  t.mock.method(globalThis,'setTimeout',()=>{})
  for(const id of Object.keys(cleaningRack)){
    const {s,w,p}=home(id)
    let saves=0,clean
    const save=()=>++saves
    const rack=bedroomMenu(s,w,{save,stowCamera:()=>true},(at,done)=>{
      assert.deepEqual(at,cleaningRack[id].stand)
      done()
    })
    const tick=()=>{for(let i=0;i<60;i++)w.tick(.1)}
    const choose=key=>assert.ok(rack.choose('cleaningRack',key))
    assert.deepEqual(rack.options('cleaningRack').map(row=>row.id),['broom','mop'])
    choose(id)
    w.player.stop()
    tick()
    assert.equal(heldCleaner(s.life,p),null)
    choose(id)
    tick()
    assert.equal(heldCleaner(s.life,p),id)
    assert.ok(handsBusy(p))
    assert.deepEqual(rack.options('cleaningRack').map(row=>row.id),['hangTool'])
    const copy=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
    const loaded=restoreWorld(copy).player.person
    assert.equal(heldCleaner(copy.estate.life,loaded),id)
    assert.equal(loaded.housework.tool,id)
    pocketActions(s,w.player,{},save,(name,label,func)=>{
      assert.equal(name,'cleanFloor')
      clean=func
    })
    clean()
    assert.ok(p.active.floorTool.cleaning)
    w.player.stop()
    tick()
    assert.equal(s.life.housekeeping.floor,undefined)
    clean()
    tick()
    assert.ok(alreadyClean(s.life.housekeeping,id,[p.x,p.y]))
    assert.equal(s.life.housekeeping.floor.length,1)
    choose('hangTool')
    tick()
    assert.equal(handsBusy(p),false)
    assert.deepEqual(s.life.housekeeping.tools,{})
    assert.equal(saves,3)
  }
})

test('不隔空拿工具，家人借用时不抢夺，玩家清扫过的区域不重复扫',()=>{
  const {s,w,p}=home('broom'),cook=w.people.mom.person
  s.minute=577
  p.cupId=1
  assert.equal(changeCleaner(s,p,'broom',true),'cup.hands')
  delete p.cupId
  assert.equal(changeCleaner(s,p,'broom',true),undefined)
  const state=s.life.housekeeping
  assert.equal(changeCleaner(s,cook,'broom',true),'house.away')
  state.active={slot:0,tool:'broom',who:cook.id,action:'take',time:0}
  const schedule=()=>housekeeping(s,w,[cook],()=>assert.fail('不应另去拿扫帚'),null,.1)
  assert.ok(schedule().includes(cook))
  assert.equal(heldCleaner(s.life,p),'broom')
  moveZone(w.player,'hall',[773,457],-1.34)
  assert.equal(changeCleaner(s,p,'broom',false),'yard.away')
  assert.equal(finishFloor(s,cook,'broom'),false)
  assert.ok(finishFloor(s,p,'broom'))
  schedule()
  assert.deepEqual(state.finished,[0])
  assert.equal(heldCleaner(s.life,p),'broom')
  assert.ok(!alreadyClean(state,'mop',[p.x,p.y]))
})
