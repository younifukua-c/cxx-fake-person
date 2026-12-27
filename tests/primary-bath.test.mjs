import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {advanceClock} from '../src/core/bedtime-skip.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {requestWash,leaveQueue} from '../src/core/washroom.js'
import {bathMode,doses,washAtBasin} from '../src/core/bath-care.js'
import {moveZone,yard,yardOrigin} from '../src/core/grounds.js'
import {groundPoint} from '../src/core/property-space.js'
import {primaryBathroom,primaryFixtures,primaryLanding} from '../src/core/wash-layout.js'
import {inPrimaryBath,primaryOutline,primaryPassage,bathroomPoint} from '../src/core/primary-bath.js'
import {estateTrees} from '../src/core/woodland.js'
import {level,target} from '../src/core/room.js'
import {feet,walkY} from '../src/core/walk-plane.js'
import {visiblePlace,placePoint} from '../src/core/interaction-range.js'
import {placeOptions} from '../src/ui/place-options.js'
import {browsingPoint,useCare} from '../src/ui/bath.js'

const foyer=[1020,674]
function home(at=foyer){
  const w=newHousehold(3),s=estate(w),p=w.player.person
  initLife(s,w)
  moveZone(w.player,'hall',at,1)
  return {s,w,p}
}
function until(s,w,done,limit=400){
  for(let i=0;i<limit;i++){
    advanceClock(s,w.player.person,.1);advanceLife(s,w,.1);w.tick(.1)
    if(done())return
  }
  const {x,y,task}=w.player.person
  assert.fail(JSON.stringify({x,y,task,room:s.life.plan.primary,queue:s.life.plan.primaryQueue}))
}
const action=(s,w,id,mode)=>useCare(s,w,id,'care-'+mode,{stowCamera:()=>true},
  (point,done)=>w.player.go(point,done),(room,key)=>requestWash(s,w.player.person.id,room,key))

test('主卫仅从主卧通过，点位投影、门洞净空、外墙与树木避让相符',()=>{
  const frame={hall:{scale:1,x:0,y:0}}
  const hero={zone:'hall',x:161,y:410}
  for(const [id,{at,icon}] of Object.entries(primaryFixtures)){
    assert.equal(target(...icon.slice(2))[0],id)
    assert.equal(groundPoint(frame,...icon.slice(2)).zone,'hall')
    assert.deepEqual(placePoint(id),at)
    assert.ok(level.walkable(at))
    if(id==='primaryDoor')continue
    assert.ok(!visiblePlace(hero,id))
    const path=level.route(foyer,at)
    assert.deepEqual(path.at(-1),at)
    let prev=foyer,crossed=false
    for(const end of path){
      assert.ok(level.clear(prev,end))
      for(let i=0;i<=50;i++){
        const [x,y]=prev.map((v,j)=>v+(end[j]-v)*i/50)
        const [along,out]=primaryPassage.local(x,feet({x,y,zone:'hall'}))
        if(Math.abs(out)>32)continue
        assert.ok(Math.abs(along)+32<=primaryPassage.width/2)
        crossed=true
      }
      prev=end
    }
    assert.ok(crossed)
  }
  for(const [d,z] of [[179,105],[184,252],[444,284]]){
    const [x,y]=bathroomPoint(d,z)
    assert.ok(!level.walkable([x,walkY(x,y,'hall')]))
  }
  for(const [x,y] of [...primaryOutline,primaryLanding(true)])
    assert.ok(!yard.walkable([x-yardOrigin[0],y-yardOrigin[1]]))
  assert.equal(groundPoint(frame,...bathroomPoint(572,420)).zone,'yard')
  assert.ok(!estateTrees.some(t=>inPrimaryBath(t.x+yardOrigin[0],t.y+yardOrigin[1],t.clearance)))
})

test('从门厅经主卧进入，洗脸、坐厕冲水、洗头、泡澡，归档后从同扇门出来',()=>{
  const {s,w,p}=home()
  const choices=id=>placeOptions(id,s.life,p,{}).map(row=>row.id)
  assert.deepEqual(choices('primaryDoor'),['care-cross'])
  assert.deepEqual(choices('familyBasin'),['care-hands','care-face'])
  assert.deepEqual(choices('primaryWC'),['care-toilet'])
  assert.deepEqual(choices('primaryTub'),['care-rinse','care-hair','care-bathe','care-full'])
  assert.deepEqual(choices('primaryShampoo'),['care-hair','care-full'])
  assert.deepEqual(choices('primaryGel'),['care-bathe','care-full'])
  action(s,w,'primaryDoor','cross')
  until(s,w,()=>!p.walking)
  assert.deepEqual([p.x,p.y],primaryLanding(true))
  assert.deepEqual(placePoint('primaryDoor',p),primaryLanding(true))
  assert.ok(!visiblePlace(p,'bathTub'))
  w.player.go(primaryBathroom.basin.at)
  until(s,w,()=>!p.walking)
  assert.ok(washAtBasin(s,p,'familyBasin','face'))
  assert.equal(s.life.plan.hygiene[p.id].basin,'familyBasin')
  for(const [id,mode] of [['primaryWC','toilet'],['primaryShampoo','hair'],['primaryGel','bathe'],['primaryTub','full']]){
    assert.ok(action(s,w,id,mode))
    until(s,w,()=>!!s.life.plan.primary)
    assert.equal(s.life.plan.primary.mode,mode)
    assert.ok(p.private)
    assert.deepEqual([p.x,p.y],placePoint(id))
    if(mode==='full')break
    until(s,w,()=>!s.life.plan.primary)
    if(mode==='toilet'){
      const flush=s.life.cues.find(event=>event.type==='flush')
      assert.deepEqual([flush.x,flush.y],primaryBathroom.wc.at)
    }
  }
  assert.deepEqual(s.life.primaryToiletries,{shampoo:31,gel:39})
  const snap=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const after=snap.estate,world=restoreWorld(snap),guest=world.player.person
  assert.ok(guest.private)
  until(after,world,()=>!guest.private)
  assert.equal(after.life.plan.hygiene[p.id].facility,'primary')
  action(after,world,'primaryDoor','cross')
  until(after,world,()=>!guest.walking)
  assert.deepEqual([guest.x,guest.y],primaryLanding(false))
  assert.deepEqual(after.life.primaryToiletries,{shampoo:30,gel:38})
  assert.equal(doses(after.life,'shampoo'),32)
  assert.equal(doses(after.life,'gel'),40)
})

test('主卫占用中点地不能闯入，公卫照常使用，缺货和退出队列不消耗',()=>{
  const {s,w,p}=home(primaryLanding(false)),{plan}=s.life
  s.life.primaryToiletries={shampoo:0,gel:2}
  assert.ok(!requestWash(s,p.id,'primary','hair'))
  assert.ok(requestWash(s,p.id,'primary','bathe'))
  assert.ok(leaveQueue(plan,p.id))
  assert.equal(doses(s.life,'gel','primary'),2)
  plan.primary={id:'mom',mode:'rinse',started:s.minute,until:s.minute+bathMode('rinse').minutes}
  assert.equal(browsingPoint('primaryTub',plan),'primaryDoor')
  assert.equal(browsingPoint('bathTub',plan),'bathTub')
  assert.ok(requestWash(s,p.id,true,'hair'))
  assert.ok(leaveQueue(plan,p.id))
  w.player.go(primaryBathroom.tub.at)
  let ticks=0
  until(s,w,()=>++ticks===36)
  assert.ok(!inPrimaryBath(p.x,feet(p)))
  plan.primary=null
  until(s,w,()=>!p.walking)
  assert.deepEqual([p.x,p.y],primaryBathroom.tub.at)
})

test('轮换使用主卫，前一人先让出门口，两种排队顺序都不会在窄道相撞',()=>{
  for(const first of ['zhou','dad']){
    const second=first==='zhou'?'dad':'zhou'
    const {s,w}=home(),{plan}=s.life
    moveZone(w.people[first],'hall',primaryLanding(false),1)
    moveZone(w.people[second],'hall',[287,410],1)
    assert.ok(requestWash(s,first,'primary','full'))
    assert.ok(requestWash(s,second,'primary','toilet'))
    until(s,w,()=>{
      const inside=id=>{
        const p=w.people[id].person
        return p.zone==='hall'&&inPrimaryBath(p.x,feet(p))
      }
      assert.ok(!inside(first)||!inside(second))
      if(plan.primary?.id===second)assert.ok(plan.hygiene?.[first]?.bath)
      return !!plan.hygiene?.[second]?.toilet
    })
    assert.deepEqual(plan.primaryQueue,[])
    assert.equal(plan.primary,null)
  }
})
