import test from 'node:test'
import assert from 'node:assert/strict'
import {human} from '../src/core/humans.js'
import {level,stops} from '../src/core/room.js'
import {seats,seatAt} from '../src/core/furniture.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,tableSeat,tablePlace} from '../src/core/daily-life.js'
import {inReach,visiblePlace} from '../src/core/interaction-range.js'

const carpet=[754,472]
const chairs=Object.keys(seats)
function walk(h,done){
  for(let i=0;i<1800&&!done();i++){
    const p=h.person,a=[p.x,p.y]
    h.tick(1/60)
    assert.ok(level.clear(a,[p.x,p.y]),'foot left the accessible floor')
  }
  assert.ok(done(),'did not reach '+h.person.goal)
}
test('all chair pads work, wait for sitting, leave by the side and return to open floor',()=>{
  const h=human('zhou',{start:carpet},[])
  const p=h.person
  p.zone='hall'
  for(const id of chairs){
    const seat=seats[id]
    assert.equal(seatAt(...seat.pad),id)
    assert.ok(level.clear(seat.entry,seat.at),id)
    let arrivals=0
    assert.ok(h.takeSeat(id,()=>{assert.equal(p.gait.seat,1);arrivals++}))
    walk(h,()=>arrivals===1)
    assert.equal(p.seat,id)
    assert.deepEqual([p.x,p.y],seat.at)
    assert.ok(Math.cos(p.heading-seat.face)>.998)
    if(id.startsWith('dining-')){
      assert.ok(inReach(p,'map'))
      assert.ok(visiblePlace(p,'map'))
    }
    h.go(carpet)
    walk(h,()=>!p.walking)
    assert.deepEqual([p.x,p.y],carpet)
    assert.equal(p.gait.seat,0)
    assert.equal(arrivals,1)
  }
})
test('reserve a seat through rising, cancel a changed destination without replaying the meal',()=>{
  const occupants=[]
  const a=human('zhou',{start:carpet,occupants},[])
  const b=human('dad',{start:stops.desk,occupants},[])
  occupants.push(a.person,b.person)
  const id='dining-east'
  assert.ok(a.takeSeat(id,()=>assert.fail('cancelled meal')))
  assert.equal(b.takeSeat(id),false)
  a.go([700,468])
  assert.ok(b.available(id))
  walk(a,()=>!a.person.walking)
  assert.ok(a.takeSeat(id))
  walk(a,()=>a.person.gait?.seat===1)
  a.go(carpet)
  assert.equal(b.available(id),false)
  walk(a,()=>!a.person.walking)
  assert.ok(b.available(id))
})
test('a returning resident waits for the player to leave the armchair before approaching',()=>{
  const occupants=[]
  const hero=human('zhou',{start:stops.father,occupants},[])
  occupants.push(hero.person)
  assert.ok(hero.takeSeat('fireside'))
  walk(hero,()=>hero.person.gait?.seat===1)
  const resident=human('dad',{occupants},[
    {at:stops.stove,face:0,seconds:.3,action:'watch'},
    {seat:'fireside',action:'clean',seconds:12}
  ])
  occupants.push(resident.person)
  for(let i=0;i<240;i++)resident.tick(1/60)
  assert.equal(resident.person.walking,false)
  assert.deepEqual([resident.person.x,resident.person.y],stops.stove)
  hero.go([425,603])
  for(let i=0;i<1000&&resident.person.gait.seat<1;i++){
    hero.tick(1/60)
    resident.tick(1/60)
    assert.ok(!hero.person.seatContact||!resident.person.seatContact)
  }
  assert.equal(resident.person.seat,'fireside')
})
test('the selected dining seat exchanges assignments without duplicating a diner',()=>{
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  for(const key of chairs.filter(id=>id.startsWith('dining-'))){
    s.life.chair=key
    assert.equal(tableSeat(s,w.player.person),key)
    assert.equal(new Set(w.all.map(p=>tablePlace(s,p))).size,w.all.length)
  }
})
test('kitchen traffic cannot cut across the table or the parked chairs',()=>{
  const top=[846,359]
  const occupied=[[723,384],[796,409],[858,400],[905,308]]
  for(const xy of [top,...occupied])assert.ok(!level.walkable(xy),String(xy))
  for(const start of [[765,232],[719,351],[972,312],stops.map,carpet]){
    for(const dest of [stops.father,stops.exit,stops.mother,stops.map]){
      let a=start
      for(const b of level.route(start,dest)){
        assert.ok(level.clear(a,b))
        for(let i=0;i<=20;i++){
          const x=a[0]+(b[0]-a[0])*i/20
          const y=a[1]+(b[1]-a[1])*i/20
          for(const [cx,cy] of occupied)assert.ok(Math.hypot(x-cx,(y-cy)*2.18)>30,[x,y,cx,cy].join())
        }
        a=b
      }
      assert.deepEqual(a,dest)
    }
  }
  assert.equal(seatAt(812,324),undefined)
})
