import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,decision} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {height} from '../src/core/gait.js'
import {stops} from '../src/core/room.js'
import {manorCamera} from '../src/render/manor-camera.js'
import {groundPoint,onEstate,door} from '../src/core/property-space.js'
import {moveZone,enterZone,atGate,siteAt,sites,yard,gateDesk} from '../src/core/grounds.js'
import {requestWash,leaveQueue,deodorize} from '../src/core/washroom.js'
import {bathroomEntry} from '../src/core/estate-layout.js'
import {visitGarden} from '../src/core/garden.js'
import {obstacle,finishChore} from '../src/core/yard-work.js'
import {storeSupply,supplyStops} from '../src/core/held-supply.js'
import {barnStops} from '../src/core/barn-space.js'
import {feedSpots,advanceFeed} from '../src/core/livestock.js'
import {village,dailyCaller,contacts,answerCall,deliver,parcelAction,statusOf} from '../src/core/neighbours.js'
import {goods} from '../src/core/provisions.js'
import {flawIds} from '../src/core/temperament.js'

function game(seed=3){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  return {w,s,p:w.player.person}
}
const save=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
const step=(s,w,n)=>{for(let i=0;i<n;i++){
  advance(s,.1/18);advanceLife(s,w,.1);w.tick(.1)
}}
test('one physical doorstep, same height, foot plant and screen coordinates in either direction',()=>{
  const {w,p}=game()
  const lens=manorCamera()
  lens.connect(p)
  const f=lens.frame()
  for(const [zone,at,id] of [['hall',sites.indoor.iconAt,'indoor'],['yard',sites.shed.iconAt,'shed'],['yard',[1352,521],'gate']]){
    const {scale,x,y}=f[zone]
    const hit=groundPoint(f,x+scale*at[0],y+scale*at[1])
    assert.equal(hit.zone,zone)
    assert.equal(siteAt(zone,...hit.local),id)
  }
  assert.equal(enterZone(w,w.player,'yard'),false)
  moveZone(w.player,'hall',door.hall,1)
  lens.zoom(2,900,500)
  const foot=()=>p.gait.legs.map(leg=>onEstate(p.zone,leg.x,leg.y))
  const before=foot(),original=lens.frame(),h=height(p)
  for(const dest of ['yard','hall']){
    assert.ok(enterZone(w,w.player,dest))
    assert.deepEqual(foot(),before)
    assert.deepEqual(lens.frame().hall,original.hall)
    assert.equal(height(p),h)
    assert.equal(lens.frame().scale,original.scale)
  }
})
test('the gate desk blocks feet without cutting off the gate, home or chores',()=>{
  assert.equal(yard.walkable([gateDesk.x,gateDesk.y-18]),false)
  for(const id of ['home','pen','garden','shed','barn']){
    const {at}=sites[id]
    const route=yard.route(at,sites.gate.at)
    assert.deepEqual(route.at(-1),sites.gate.at)
    let from=at
    for(const to of route){
      assert.ok(yard.clear(from,to))
      from=to
    }
  }
})
test('the same admitted guest walks the road, enters and can reload on the way without teleporting',()=>{
  const {s,w}=game(),g=w.people.gu.person
  const id=g.profileId
  g.memory.say('sign')
  assert.ok(w.admit()&&decision(s,'admit'))
  s.life.gate=false
  w.tick(.6)
  const data=save(s,w),next=restoreWorld(data)
  const guest=next.people.gu.person
  assert.deepEqual([guest.x,guest.y,guest.arriving],[g.x,g.y,'gate'])
  let last=onEstate(guest.zone,guest.x,guest.y)
  for(let i=0;i<450&&guest.zone!=='hall';i++){
    next.tick(.05)
    const here=onEstate(guest.zone,guest.x,guest.y)
    assert.ok(Math.hypot(here[0]-last[0],here[1]-last[1])<16)
    last=here
  }
  assert.equal(guest.zone,'hall')
  assert.equal(guest.profileId,id)
  assert.ok(guest.memory.state.admitted)
  assert.equal(data.estate.stock.cash,350)
})
test('private indoor use resumes exactly once, hand washing has no flush and the guest can wait',()=>{
  const {s,w,p}=game()
  moveZone(w.player,'hall',sites.indoor.at,1)
  assert.ok(requestWash(s,p.id,true))
  assert.ok(!requestWash(s,p.id,false))
  step(s,w,3)
  assert.ok(p.walking&&!p.private)
  for(let i=0;i<65&&!p.private;i++)step(s,w,1)
  assert.ok(p.private)
  assert.deepEqual([p.x,p.y],bathroomEntry.toilet)
  const saved=save(s,w),next=restoreWorld(saved)
  assert.ok(next.player.person.private)
  step(saved.estate,next,110)
  const {life}=saved.estate
  assert.equal(saved.estate.guest,'waiting')
  assert.ok(!next.player.person.private)
  const toilet=life.plan.hygiene[p.id].toilet
  assert.ok(requestWash(saved.estate,p.id,true,'wash'))
  const visitor=next.player.person
  for(let i=0;i<65&&!visitor.private;i++)step(saved.estate,next,1)
  assert.ok(visitor.private)
  assert.deepEqual([visitor.x,visitor.y],bathroomEntry.mirror)
  step(saved.estate,next,80)
  assert.ok(life.plan.hygiene[p.id].wash>toilet)
  assert.equal(life.plan.hygiene[p.id].toilet,toilet)
  assert.deepEqual(life.cues.filter(e=>e.type==='flush').map(e=>e.zone),['hall'])
})
test('waiting, leaving and clearing an odour respect the queue',()=>{
  const {s,w,p}=game()
  moveZone(w.player,'yard',sites.shed.at,1)
  const plan=s.life.plan
  plan.airUntil=s.minute+1
  assert.ok(requestWash(s,p.id))
  assert.equal(deodorize(s,p.id),false)
  step(s,w,1)
  assert.ok(!p.private)
  assert.equal(deodorize(s,'dad'),false)
  assert.ok(deodorize(s,p.id))
  assert.ok(leaveQueue(plan,p.id))
  assert.ok(!leaveQueue(plan,p.id))
  assert.ok(!plan.using)
})
test('farm proximity, daily costs, supplies, dry beds and gate do not overlap',()=>{
  const {s,w,p}=game()
  const before={...s.stock}
  const doWork=k=>finishChore(s,w,p,k,s.day)
  assert.equal(visitGarden(s,p),null)
  moveZone(w.player,'yard',sites.garden.at,0)
  const visit=visitGarden(s,p)
  assert.equal(visit.finish('harvest',7,130),'')
  assert.ok(visit.finish('harvest',7,130))
  visit.grip('can')
  assert.equal(visit.finish('water',4,80),'')
  assert.equal(s.life.garden.beds[4].moisture,100)
  visit.close()
  moveZone(w.player,'yard',sites.pen.at,0)
  assert.ok(!atGate(p))
  assert.equal(obstacle(s,p,'feed'),'needstraw')
  moveZone(w.player,'yard',sites.barn.at,0)
  assert.ok(!doWork('straw'),'cannot pick up a bale through a closed barn')
  moveZone(w.player,'yard',barnStops.straw.at,0)
  assert.ok(doWork('straw'))
  assert.ok(!finishChore(s,w,p,'wood',s.day-1))
  moveZone(w.player,'yard',sites.pen.at,0)
  assert.ok(doWork('feed'))
  moveZone(w.player,'yard',feedSpots.eggs.at,0)
  assert.ok(!doWork('eggs'),'feeding the cow does not lead the hens away')
  moveZone(w.player,'yard',barnStops.grain.at,0)
  assert.ok(doWork('grain'))
  moveZone(w.player,'yard',feedSpots.grain.at,0)
  assert.ok(doWork('scatter'))
  advanceFeed(s.life,2.5)
  moveZone(w.player,'yard',feedSpots.eggs.at,0)
  assert.ok(doWork('eggs'))
  assert.equal(s.stock.food,before.food+1)
  assert.equal(p.heldSupply.kind,'eggs')
  moveZone(w.player,'hall',supplyStops.fridge.at,0)
  assert.ok(storeSupply(s,p))
  assert.equal(s.stock.food,before.food+2)
  assert.equal(s.stock.water,before.water-1)
})
test('100 distinct fixed contacts, reproducible incoming calls, no disturbance to people or traits',()=>{
  assert.equal(village.size,100)
  for(const key of ['name','request','reply'])assert.equal(new Set([...village.values()].map(n=>n[key])).size,100)
  let generated=0
  for(let seed=0;seed<1000;seed++){
    const p=dailyCaller({seed,day:7})
    assert.deepEqual(p,dailyCaller({seed,day:7}))
    if(!village.has(p.id))generated++
  }
  assert.ok(generated>850&&generated<950)
  for(const person of village.values()){
    const {w,s,p}=game(person.age)
    assert.ok(goods[person.need]&&goods[person.offer]&&flawIds.includes(person.flaw))
    assert.ok(w.all.every(a=>a.traits.length===0))
    assert.ok(!answerCall(s,p,person.id,true))
    moveZone(w.player,'hall',stops.phone,0)
    assert.ok(answerCall(s,p,person.id,true))
    assert.ok(!answerCall(s,p,person.id,true))
    assert.ok(!deliver(s,p,person.id,'pack'))
    moveZone(w.player,'yard',barnStops.parcel.at,1)
    assert.equal(parcelAction(s,p),'pack')
    assert.ok(deliver(s,p,person.id,'pack'))
    assert.ok(!deliver(s,p,person.id,'pack'))
    assert.ok(!deliver(s,p,person.id,'collect'))
    s.day++
    const book=contacts(s).map(n=>n.id)
    assert.equal(book[0],person.id)
    assert.ok(book.slice(0,2).includes(dailyCaller(s).id))
    assert.equal(new Set(book).size,book.length)
    assert.equal(statusOf(s,person.id),'arrived')
    assert.ok(deliver(s,p,person.id,'collect'))
    assert.ok(!deliver(s,p,person.id,'collect'))
    assert.ok(s.life.calls[person.id].trust>38)
    assert.ok(w.all.every(a=>a.traits.length===0))
  }
})
