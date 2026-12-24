import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {moveZone,sites} from '../src/core/grounds.js'
import {visitGarden,stepGarden,difficulty} from '../src/core/garden.js'

function start(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  moveZone(w.player,'yard',sites.garden.at,0)
  const p=w.player.person,v=visitGarden(s,p)
  return {s,w,p,v,g:s.life.garden}
}

test('farm: tools, stroke length, placement, recovery, batch cover and single payments',()=>{
  const {s,p,v,g}=start()
  const initial={...s.stock},energy=s.people[p.id].energy
  assert.ok(v.finish('till',8,142))
  v.grip('hoe')
  assert.ok(v.finish('till',8,3))
  assert.equal(s.people[p.id].energy,energy)
  for(const i of [8,9])assert.equal(v.finish('till',i,140),'')
  assert.ok(v.finish('till',8,140))
  assert.equal(v.scoop('greens',1),0)
  v.grip('')
  assert.equal(v.scoop('greens',7),7)
  assert.equal(s.stock.seed,initial.seed-1)
  assert.equal(v.finish('seed',8,0,false,.072,.19),'')
  assert.deepEqual(g.beds[8].grains,[{kind:'greens',x:.072,z:.19}])
  assert.ok(v.recover(8,0))
  assert.equal(v.count,7)
  assert.equal(g.loose.greens,24)
  assert.ok(!v.recover(8,0))
  for(const i of [8,9])assert.equal(v.finish('seed',i,0),'')
  v.grip('')
  assert.equal(v.scoop('tomato',1),1)
  assert.equal(v.finish('seed',8,0),'mixed')
  assert.equal(v.count,1)
  v.grip('')
  for(const i of [8,9])assert.equal(v.finish('cover',i,120),'')
  assert.ok(!v.recover(8,0))
  v.grip('can')
  assert.equal(v.finish('water',8,60),'')
  assert.ok(v.finish('water',8,60))
  assert.equal(v.finish('water',9,60),'')
  assert.equal(s.stock.water,initial.water-1)
  assert.equal(g.water,2)
  v.close()
  assert.ok(v.finish('water',3,60))
})

test('farm: plants grow only in wet soil, pest removal needs a jar only when keeping the insect',()=>{
  const {s,w,p,v,g}=start()
  s.weather={id:'clear'}
  g.speed=1000
  g.beds[1].moisture=0
  s.minute+=4
  stepGarden(s,w)
  assert.equal(g.beds[1].growth,65)
  assert.equal(g.beds[3].growth,100)
  assert.equal(v.finish('harvest',3,120),'holes')
  assert.ok(v.finish('pest',3,80,true))
  v.grip('tongs')
  assert.equal(v.finish('pest',3,100),'')
  assert.equal(g.caught,0)
  assert.equal(g.beds[3].bitten,true)
  assert.ok(v.finish('harvest',3,120))
  v.grip('')
  const food=s.stock.food
  assert.equal(v.finish('harvest',3,120),'')
  assert.equal(g.beds[3].bitten,false)
  assert.ok(v.finish('harvest',3,120))
  assert.equal(v.finish('harvest',0,120),'')
  assert.ok(g.beds[0].buried&&g.beds[0].growth<100)
  assert.ok(v.finish('harvest',0,120))
  assert.equal(s.stock.food,food+2)
  const before=difficulty(s,p,'till')
  g.practice[p.id].till=1e8
  assert.ok(difficulty(s,p,'till').distance<before.distance)
  assert.ok(difficulty(s,p,'till').cost<before.cost)
  v.grip('hoe')
  assert.equal(v.finish('till',8,34),'')
  assert.equal(g.practice[p.id].till,1e8+1)
})

test('farm: dew is cosmetic, eggs and caterpillar resolve independently in either order',()=>{
  const {s,w,p,v,g}=start(),bed=g.beds[3],stats=s.people[p.id],before=stats.energy
  assert.ok(v.wipeDew(3,2))
  assert.ok(!v.wipeDew(3,2))
  assert.equal(stats.energy,before)
  assert.equal(g.practice[p.id].pest,0)
  assert.equal(v.finish('eggs',3,80,true),'wrong')
  assert.equal(v.finish('eggs',3,0),'')
  assert.ok(bed.pest&&!bed.eggs)
  assert.equal(v.finish('eggs',3,0),'wrong')
  assert.equal(g.practice[p.id].pest,1)
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const next=restoreWorld(save),other=visitGarden(save.estate,next.player.person)
  const persisted=save.estate.life.garden.beds[3]
  assert.deepEqual(persisted.wiped,[2])
  assert.ok(!persisted.eggs&&persisted.pest)
  assert.equal(other.finish('pest',3,0),'')
  assert.equal(save.estate.life.garden.practice[p.id].pest,2)
  assert.equal(save.estate.life.garden.caught,0)
  v.close()
  assert.ok(!v.wipeDew(3,1))
  delete bed.eggs;delete bed.wiped;delete g.clutches
  const restored=visitGarden(s,p)
  assert.ok(bed.eggs)
  assert.equal(restored.finish('pest',3,0),'')
  assert.ok(bed.eggs&&!bed.pest)
  assert.ok(restored.grip('jar')&&restored.grip('tongs'))
  assert.equal(restored.finish('eggs',3,80,true),'')
  assert.ok(!bed.pest&&!bed.eggs)
  assert.equal(g.clutches,1)
  assert.equal(g.caught,0)
  assert.equal(restored.finish('eggs',3,80,true),'wrong')
  assert.equal(g.clutches,1)
})

test('farm: a dropped tool persists, and only a parent who spots it after the grace period reacts',()=>{
  const {s,w,p,v,g}=start()
  const dad=w.people.dad.person
  v.grip('hoe');assert.ok(v.drop(0,0));assert.ok(!v.grip('hoe'))
  Object.assign(dad,{zone:'yard',x:485,y:652,heading:Math.PI,gaze:Math.PI,private:false})
  const mood=s.people.dad.mood
  s.minute+=g.delay-1;stepGarden(s,w)
  assert.equal(s.people.dad.mood,mood)
  dad.gaze=0
  s.minute+=4;stepGarden(s,w)
  assert.equal(s.people.dad.mood,mood)
  dad.gaze=Math.PI
  stepGarden(s,w);stepGarden(s,w)
  assert.equal(s.people.dad.mood,mood-g.penalty)
  assert.deepEqual(g.rack.hoe.seen,['dad'])
  v.scoop('greens',3)
  assert.equal(v.finish('seed',9,0),'')
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const next=restoreWorld(save),other=visitGarden(save.estate,next.player.person)
  assert.deepEqual(save.estate.life.garden,g)
  assert.equal(other.count,0)
  assert.equal(save.estate.life.garden.loose.greens,23)
  assert.ok(other.grip('hoe',true))
  assert.equal(other.tool,'hoe')
  assert.deepEqual(save.estate.life.garden.rack,{})
  assert.deepEqual(save.estate.people[p.id].traits,s.people[p.id].traits)
})
