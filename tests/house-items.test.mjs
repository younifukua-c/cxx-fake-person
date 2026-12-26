import assert from 'node:assert/strict'
import {test} from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate,decision} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {syncPeople,checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {level} from '../src/core/room.js'
import {bedroomItems,bedroomHit} from '../src/core/bedroom-layout.js'
import {bedIssue} from '../src/core/bedroom-life.js'
import {seasoningIssue} from '../src/core/seasoning.js'
import {handsBusy,waterBlock} from '../src/core/drinking.js'
import {useCabinet} from '../src/core/bedroom-storage.js'
import {coatStand,takeHomeItem} from '../src/core/home-gear.js'
import {hooks} from '../src/core/coat-hooks.js'
import {atHome,itemHome,carriedItem,operateItem,useShelf,shelfItems,
  takeMisplaced,returnMisplaced,misplacedItems,dropMisplaced} from '../src/core/house-items.js'
import {bedroomMenu} from '../src/ui/bedroom.js'
import {homeTarget} from '../src/ui/home-actions.js'

function home(){
  const w=newHousehold(60),s=estate(w)
  initLife(s,w)
  decision(s,'refuse')
  syncPeople(s,w)
  const p=w.player.person,gear=coatStand(s.life)
  return {s,w,p,life:s.life,gear}
}
const stand=(w,id)=>moveZone(w.player,'hall',itemHome(id),0)
const save=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))

test('书、药箱和打火机取放归档，抽屉、距离与持有条件必须同时满足',()=>{
  const {s,w,p,life}=home()
  for(const id of shelfItems){
    if(id!=='lighter')assert.equal(bedroomHit(...bedroomItems[id].icon.slice(2)),id)
    assert.ok(level.walkable(itemHome(id)))
    assert.ok(atHome(life,id))
    if(id!=='lighter')assert.equal(useShelf(life,p,id,true),'outOfReach')
    stand(w,id)
    if(id==='lighter'){
      assert.equal(useShelf(life,p,id,true),'changed')
      assert.equal(useCabinet(life,p,'twinDrawer','open'),undefined)
    }
    p.cupId='cup3'
    assert.equal(useShelf(life,p,id,true),'freeHands')
    delete p.cupId
    assert.equal(useShelf(life,p,id,true),undefined)
    assert.equal(useShelf(life,p,id,true),'changed')
    assert.equal(carriedItem(life,p),id)
    assert.ok(handsBusy(p))
    assert.equal(bedIssue(s,w,'ownBed'),'hands')
    assert.equal(waterBlock(p),'hands')
    assert.equal(seasoningIssue(s,p,'take','salt'),'hands')
    const stored=save(s,w),restored=restoreWorld(stored)
    assert.equal(carriedItem(stored.estate.life,restored.player.person),id)
    assert.ok(!atHome(stored.estate.life,id))
    assert.equal(useShelf(life,p,id,false),undefined)
    assert.equal(useShelf(life,p,id,false),'changed')
    assert.deepEqual(misplacedItems(life),[])
    moveZone(w.player,'hall',[1337,573],0)
  }
})

test('药箱扣既有药品，翻阅页数独立，打火机随点灯与收起熄灭',()=>{
  const {s,w,p,life}=home()
  for(const id of shelfItems){
    stand(w,id)
    if(id==='lighter')useCabinet(life,p,'twinDrawer','open')
    useShelf(life,p,id,true)
    if(id==='firstAid'){
      s.stock.med=1
      const me=s.people[p.id]
      me.health=100
      assert.ok(!operateItem(s,p,id))
      assert.equal(s.stock.med,1)
      me.health=43
      assert.ok(operateItem(s,p,id))
      assert.equal(s.stock.med,0)
      assert.equal(me.health,81)
      assert.ok(!operateItem(s,p,id))
    }else if(id==='lighter'){
      assert.ok(operateItem(s,p,id))
      assert.ok(life.houseItems.lighter.on)
      const lamp={kind:'light',candle:true,id:'wick:test',on:false,zone:p.zone,x:p.x,y:p.y,reach:40}
      assert.ok(takeHomeItem(s,p,lamp))
      assert.ok(life.switches[lamp.id])
      assert.ok(!life.houseItems.lighter.on)
      assert.ok(operateItem(s,p,id))
    }else{
      for(const page of [1,2,3,1]){
        assert.ok(operateItem(s,p,id))
        assert.equal(life.reading[id],page)
      }
    }
    assert.equal(useShelf(life,p,id,false),undefined)
    assert.ok(!operateItem(s,p,id))
  }
})

test('家人可拣玩家放下的书、药箱和雨具，同件物品不能重复拾取，归位途中存档可接续',()=>{
  for(const id of [...shelfItems,...Object.keys(hooks)]){
    const {s,p,w,life,gear}=home()
    if(gear[id])Object.assign(gear[id],{hanging:false,x:1337,y:573})
    else{
      stand(w,id)
      if(id==='lighter')useCabinet(life,p,'twinDrawer','open')
      useShelf(life,p,id,true)
      moveZone(w.player,'hall',[1337,573],0)
      assert.ok(dropMisplaced(life,p))
      const hit=homeTarget(life,[],{hall:{x:0,y:0,scale:1}},1337,568)
      assert.equal(hit?.id,id)
      assert.ok(takeHomeItem(s,p,hit))
      assert.ok(dropMisplaced(life,p))
    }
    const other=w.all.find(person=>person!==p&&!person.absent)
    moveZone(w.people[other.id],'hall',[1337,573],0)
    life.pantry={held:'salt'}
    assert.deepEqual(misplacedItems(life).map(o=>o.id),[id])
    assert.ok(takeMisplaced(life,id,other))
    assert.ok(!takeMisplaced(life,id,p))
    assert.ok(!takeHomeItem(s,p,{id}))
    assert.deepEqual(misplacedItems(life),[])
    const stored=save(s,w),restored=restoreWorld(stored)
    const person=restored.people[other.id].person,loaded=stored.estate.life
    assert.equal(carriedItem(loaded,person),id)
    moveZone(restored.people[other.id],'hall',itemHome(id),0)
    assert.ok(returnMisplaced(loaded,id,person))
    assert.ok(!returnMisplaced(loaded,id,person))
    if(gear[id])assert.ok(loaded.gear[id].hanging)
    else assert.ok(atHome(loaded,id))
    assert.deepEqual(misplacedItems(loaded),[])
  }
})

test('原位菜单取书、中途停手、读书与放回走同一套动作',t=>{
  const {s,p,w,life}=home(),id='fieldGuide',notes=[]
  const menu=bedroomMenu(s,w,{stowCamera:()=>true,save(){},note:(...args)=>notes.push(args)},w.player.go)
  globalThis.document={getElementById:()=>({})}
  t.after(()=>{delete globalThis.document})
  t.mock.method(globalThis,'setTimeout',()=>0)
  stand(w,id)
  function perform(key,stop=false){
    assert.ok(menu.options(id).some(row=>row.id===key&&!row.blocked))
    assert.ok(menu.choose(id,key))
    for(let i=0;i<100&&!p.active;i++)w.tick(1/60)
    assert.ok(p.active)
    if(stop)w.player.stop()
    for(let i=0;i<210&&p.active;i++)w.tick(1/60)
  }
  perform('takeItem',true)
  assert.ok(atHome(life,id))
  perform('takeItem')
  assert.equal(carriedItem(life,p),id)
  perform('useHeld',true)
  assert.ok(!life.reading)
  perform('useHeld')
  assert.equal(notes.length,1)
  assert.equal(life.reading[id],1)
  perform('returnItem')
  assert.ok(atHome(life,id))
})
