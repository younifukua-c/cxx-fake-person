import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {hearthMarks,hearthPoint} from '../src/core/hearth.js'
import {station} from '../src/core/furniture.js'
import {human} from '../src/core/humans.js'
import {actorScale,depth} from '../src/core/gait.js'
import {level,standingPoint,stops} from '../src/core/room.js'
import {fromStone} from './hearth-clearance.mjs'

test('the fire and apron exclude floor clicks, route corners, and old script positions',()=>{
  for(const p of [[410,509],[395,528],[482,525],[421,549],[465,538],hearthPoint(-105,86),hearthPoint(105,86)]){
    assert.equal(level.walkable(p),false)
    for(const q of [standingPoint(p),level.nearest(p)]){
      assert.ok(level.walkable(q))
      assert.ok(fromStone(...q)>42)
    }
  }
  for(const {at} of Object.values(hearthMarks)){
    assert.ok(level.walkable(at))
    assert.ok(fromStone(...at)>60)
    const path=level.route(stops.desk,at)
    assert.deepEqual(path.at(-1),at)
    let a=stops.desk
    for(const b of path){
      for(let i=0;i<=100;i++){
        assert.ok(fromStone(a[0]+(b[0]-a[0])*i/100,a[1]+(b[1]-a[1])*i/100)>42)
      }
      a=b
    }
  }
  assert.throws(()=>station({hearth:'missing'}),/未知炉前站位/)
})

test('walking and running toward the grate leave room for the front of each boot',()=>{
  for(const id of ['zhou','dad','mom','gu'])for(const run of [false,true]){
    const h=human(id,{start:[425,603]},[]),p=h.person
    p.zone='hall'
    h.go(hearthPoint(-25,44))
    p.running=run
    // Longest outsole row in footwear.js, measured from the ankle.
    const toe=141*actorScale(p)
    for(let i=0;i<450;i++){
      h.tick(1/90)
      for(const leg of p.gait.legs){
        const x=leg.x+toe*Math.cos(leg.yaw),y=leg.y+depth*toe*Math.sin(leg.yaw)
        assert.ok(fromStone(x,y)>0,id+' toe over the hearth')
      }
    }
    assert.equal(p.walking,false)
    assert.deepEqual([p.x,p.y],standingPoint(hearthPoint(-25,44)))
  }
})

test('a seated resident warms up on the rug and returns without stepping onto the stone',()=>{
  for(const seed of [0,9]){
    const w=newHousehold(seed),p=w.people.dad.person
    let warm=false,departed=false,returned=false
    for(let i=0;i<90*85;i++){
      w.tick(1/90)
      assert.ok(level.walkable([p.x,p.y]))
      for(const foot of p.gait.legs)assert.ok(fromStone(foot.x,foot.y)>30)
      if(p.task==='warm'&&!p.walking){
        assert.deepEqual([p.x,p.y],hearthMarks.tend.at)
        warm=true
      }
      if(warm&&p.x>628)departed=true
      if(departed&&p.gait.seat>.95){returned=true;break}
    }
    assert.ok(returned)
  }
})

test('a save made inside the old fireplace restores to clear floor and resumes the routine',()=>{
  const w=newHousehold(0),state=estate(w)
  for(let i=0;i<300&&w.people.dad.person.task!=='warm';i++)w.tick(.1)
  assert.equal(w.people.dad.person.task,'warm')
  const save=checkpoint(state,w,{box:{},soup:{}},{})
  Object.assign(save.activities.dad,{x:410,y:509})
  Object.assign(save.hero,{x:482,y:525})
  const loaded=restoreWorld(JSON.parse(JSON.stringify(save)))
  for(const p of [loaded.player.person,loaded.people.dad.person]){
    assert.ok(level.walkable([p.x,p.y]))
    assert.ok(fromStone(p.x,p.y)>42)
  }
  assert.equal(loaded.people.dad.activity().duty,save.activities.dad.duty)
})
