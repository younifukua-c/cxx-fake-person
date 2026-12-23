import {test} from 'node:test'
import assert from 'node:assert/strict'
import definitions from '../src/stories/furniture.json' with {type:'json'}
import {canPerform,validSkills} from '../src/core/skills.js'
import {canArrange,furniture,place} from '../src/core/furniture.js'
import {human} from '../src/core/humans.js'
import {household} from '../src/core/household.js'
import {reaction} from '../src/core/events.js'
import {level,stops} from '../src/core/room.js'
import {depth} from '../src/core/gait.js'
import {plan} from '../src/core/navigation.js'

test('family skills gate manual and autonomous work, independently of traits',()=>{
  for(const seed of [0,7,23]){
    const {all,player}=household(seed)
    for(const p of all){
      assert.equal(p.can('clean'),p.id==='dad')
      assert.equal(p.can('stir'),p.id==='mom')
      assert.equal(p.can('cut'),p.id==='mom')
      for(const skill of ['planting','husbandry'])assert.equal(!!p.profile.skills[skill],p.id!=='gu')
      for(const item of Object.values(furniture))assert.equal(canArrange(p.profile,item),false)
      const event={reactions:[{action:'clean',weight:1,drive:'focus'}]}
      assert.equal(!!reaction(p,event,0,new Set(),new Set()),p.id==='dad')
    }
    assert.equal(player.perform('clean',1),false)
    assert.equal(player.person.active,null)
  }
  assert.equal(validSkills({cooking:-1}),false)
  assert.equal(validSkills({unknown:1}),false)
  assert.equal(canPerform({skills:{}},'look'),true)
  assert.equal(canPerform({skills:{}},'missing'),false)
  assert.throws(()=>human('gu',{},[{action:'clean',seat:'fireside',seconds:5}]),/日程能力/)
})

test('a seat, approach and clearance are relative to the same piece',()=>{
  const source=definitions.fireside
  const moved=place(source,source.origin.map(v=>v+25))
  const original=furniture.fireside
  assert.deepEqual(moved.boundary,original.boundary.map(pair=>pair.map(v=>v+25)))
  for(const key of ['at','entry','approach'])assert.deepEqual(moved.seat[key],original.seat[key].map(v=>v+25))
  assert.ok(level.clear(original.seat.at,original.seat.entry))
  assert.ok(level.clear(original.seat.entry,original.seat.approach))
  assert.equal(canArrange({skills:{furnishing:1}},moved),true)
})

test('floor clicks and detours never use a buried edge or pass through the seat or sofa',()=>{
  for(const item of Object.values(furniture))assert.equal(level.walkable(item.origin),false,item.label)
  for(const point of [[567,517],[620,577],[605,597],[655,615],[542,485],[700,560],[605,470]]){
    assert.equal(level.walkable(point),false,String(point))
    assert.ok(level.walkable(level.nearest(point)))
  }
  const a=stops.father,b=[808,726]
  assert.equal(level.clear(a,b),false)
  for(const [from,to] of [[a,b],[b,a],[stops.visitor,a],[stops.stove,stops.exit],[stops.map,furniture.fireside.seat.at]]){
    const route=level.route(from,to)
    assert.deepEqual(route.at(-1),to)
    assert.ok(route.some(([x,y])=>x<510&&y>600))
    let prev=from
    for(const point of route){
      assert.ok(level.clear(prev,point))
      prev=point
    }
  }
  for(const id of ['zhou','gu','mom','dad']){
    const person=human(id,{start:a},[])
    person.go(b)
    for(let i=0;i<900&&person.person.walking;i++){
      person.tick(1/90)
      const {x,y}=person.person
      assert.ok(level.walkable([x,y]))
      if(i===45)person.go([905,715])
    }
    assert.deepEqual([person.person.x,person.person.y],[905,715])
  }
})

test('the seated listener turns his head, plants his feet before leaving and settles again after a circuit',()=>{
  const family=household()
  const dad=family.people.dad.person
  family.tick(.5)
  const pose=()=>[dad.x,dad.y,dad.heading,dad.gait.seat]
  const seated=pose()
  // Begin in the aisle so the listener is still seated at contact.
  Object.assign(family.player.person,{x:498,y:685})
  let reached=false
  family.approach('dad',()=>{reached=true})
  for(let i=0;i<100&&!reached;i++)family.tick(.1)
  assert.ok(reached)
  assert.deepEqual([family.player.person.x,family.player.person.y],furniture.fireside.seat.approach)
  family.tick(.6)
  assert.equal(dad.task,'listen')
  assert.deepEqual(pose(),seated)
  assert.notEqual(dad.gaze,dad.heading)
  const listener=family.player.person
  const [x,y]=furniture.fireside.seat.entry
  let left=false,returned=false,visits=0,atEntry=false
  for(let n=0;n<90*95;n++){
    family.tick(1/90)
    const near=Math.hypot(dad.x-x,dad.y-y)<2
    if(near&&!atEntry)visits++
    atEntry=near
    assert.ok(level.walkable([dad.x,dad.y]))
    assert.ok(Math.hypot(dad.x-listener.x,(dad.y-listener.y)/depth)>50,'leave room for the listener')
    if(dad.rising)assert.deepEqual([dad.x,dad.y],seated.slice(0,2))
    if(dad.speed>1){left=true;assert.ok(dad.gait.seat<.04)}
    if(left&&dad.gait.seat>.95){
      assert.deepEqual([dad.x,dad.y],seated.slice(0,2))
      assert.ok(Math.cos(dad.heading-seated[2])>.996)
      returned=true;break
    }
  }
  assert.ok(returned)
  assert.equal(visits,2)
})

test('a saved seated resident follows the current furniture contact, keeping the schedule',()=>{
  const resident=household().people.dad
  const before=resident.activity()
  assert.equal(before.seat,'fireside')
  resident.restoreActivity({...before,x:578,y:549,heading:1.54})
  assert.deepEqual(resident.activity(),before)
  assert.equal(resident.person.seatContact,furniture.fireside.seat)
  assert.equal(resident.person.walking,false)
})

test('oncoming walkers yield near the sofa and resume both routes without walking into each other',()=>{
  for(const delay of [150,200,250,300,350,375,400,445,485,510]){
    const all=[]
    const a=human('dad',{start:[410,509],heading:1.28,area:level,occupants:all},[])
    const b=human('gu',{start:[767,424],heading:1.2,area:level,occupants:all},[])
    all.push(a.person,b.person)
    const arrivals=[]
    b.go([482,525],()=>arrivals.push('guest'))
    for(let i=0;i<2700;i++){
      if(i===delay)a.go([1304,702],()=>arrivals.push('guard'))
      a.tick(1/90);b.tick(1/90)
      assert.ok(Math.hypot(all[0].x-all[1].x,(all[0].y-all[1].y)/depth)>44)
      if(arrivals.length===2)break
    }
    assert.deepEqual(arrivals.sort(),['guard','guest'],'start offset '+delay)
  }
})

test('a late obstruction in a narrow passage delays arrival without losing or repeating the action',()=>{
  const area=plan([[0,500],[500,500],[500,520],[0,520]],[])
  const people=[]
  const walker=human('zhou',{area,occupants:people,start:[40,510],heading:0},[])
  const blocker=human('dad',{area,occupants:people,start:[220,510]},[]).person
  const p=walker.person
  let arrivals=0
  walker.go([380,510],()=>arrivals++)
  people.push(p,blocker)
  for(let i=0;i<360;i++)walker.tick(1/90)
  assert.ok(p.x>40&&p.x<blocker.x-40)
  assert.equal(p.speed,0)
  assert.equal(arrivals,0)
  blocker.absent=true
  for(let i=0;i<360;i++)walker.tick(1/90)
  assert.deepEqual([p.x,p.y],[380,510])
  assert.equal(arrivals,1)
})
