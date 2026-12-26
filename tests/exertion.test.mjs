import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,dawn,decision} from '../src/core/estate.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {initLife,hurry,advanceLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {fatigueOnset,recoverAt,tenMetres,walkAt} from '../src/core/exertion.js'
import {runCost} from '../src/core/nature.js'
import {seats} from '../src/core/furniture.js'
import {riverX} from '../src/core/valley-space.js'

function yard(energy=88){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  moveZone(w.player,'yard',[535,487],0)
  const p=w.player.person,stats=s.people[p.id]
  stats.energy=energy
  advanceLife(s,w,1/60)
  return {s,w,p,stats}
}
function tick(s,w,count=1){
  for(let i=0;i<count;i++){
    w.tick(1/60)
    advanceLife(s,w,1/60)
  }
}
test('a run has push-off, flight and alternating foot strikes, paid by distance',()=>{
  const {s,w,p,stats}=yard()
  w.player.go([949,478])
  assert.ok(hurry(s,p))
  assert.ok(!hurry(s,p))
  let flight=0,contacts=new Set(),peak=0
  for(let i=0;i<240;i++){
    tick(s,w)
    const g=p.gait
    peak=Math.max(peak,p.speed)
    if(g.run>.8&&g.legs.every(f=>f.lift>2))flight++
    if(g.run>.8)for(const f of g.legs)if(f.lift===0)contacts.add(f.sign)
  }
  assert.ok(peak>240&&flight>2&&contacts.size===2)
  assert.ok(Math.abs(88-stats.energy-p.pace*runCost(p)/tenMetres)<1e-6)
  assert.ok(p.gait.legs.every(f=>!f.lift)&&!p.walking)
})
test('willpower and caution shift the soft thresholds, breath and drag precede exhaustion',()=>{
  const {s,w,p,stats}=yard(24)
  p.nature.willpower=0
  const onset=fatigueOnset(p,stats),walk=walkAt(p,stats)
  p.nature.willpower=100
  assert.ok(fatigueOnset(p,stats)<onset&&walkAt(p,stats)<walk)
  p.nature.caution=100
  const careful=fatigueOnset(p,stats)
  p.nature.caution=0
  assert.ok(fatigueOnset(p,stats)<careful)
  w.player.go([960,488])
  assert.ok(hurry(s,p))
  tick(s,w,60)
  const jog=p.speed
  assert.ok(p.wind>.36&&!p.recovery&&jog>120)
  stats.energy=6
  tick(s,w,36)
  assert.ok(p.walking&&!p.running&&p.speed<jog*.65&&p.fatigue>.8)
  assert.equal(hurry(s,p),false)
})
test('at 1% the route is cancelled and rest survives reload until the rise completes',()=>{
  const {s,w,p,stats}=yard(1.22)
  let calls=0
  w.player.go([958,477],()=>calls++)
  for(let i=0;i<300&&!p.recovery;i++)tick(s,w)
  assert.equal(stats.energy,1)
  assert.ok(p.recovery&&stats.alive&&!p.walking&&!p.goal)
  assert.equal(w.player.go([650,482]),false)
  assert.equal(w.player.perform('rest',1),false)
  const at=[p.x,p.y]
  advance(s,30)
  assert.equal(stats.energy,1)
  tick(s,w,150)
  assert.ok(p.recovery.weight===1&&stats.energy>1)
  const save=structuredClone(checkpoint(s,w,{box:{},soup:{}},{}))
  const world=restoreWorld(save),state=save.estate,hero=world.player.person
  assert.equal(hero.recovery.weight,1)
  assert.equal(world.player.go([560,480]),false)
  tick(state,world,1200)
  assert.ok(!hero.recovery&&!hero.walking&&state.people[hero.id].energy>=recoverAt)
  assert.deepEqual([hero.x,hero.y],at)
  assert.equal(calls,0)
  assert.ok(world.player.go([748,485]))
})
test('voluntary rest on a dining chair restores energy only after sitting',()=>{
  const {s,w,p,stats}=yard(46)
  const id=Object.keys(seats).find(id=>id.startsWith('dining-'))
  moveZone(w.player,'hall',seats[id].entry,0)
  assert.ok(w.player.takeSeat(id))
  tick(s,w,10)
  assert.equal(stats.energy,46)
  tick(s,w,360)
  assert.equal(p.seat,id)
  assert.ok(stats.energy>46&&!p.recovery)
  assert.ok(w.player.go(seats[id].entry))
})
test('zero from a hazard kills before overnight rest can restore energy',()=>{
  const {s,stats}=yard(18)
  decision(s,'refuse')
  s.weather={id:'frost',prepared:false}
  dawn(s)
  assert.deepEqual([stats.energy,stats.health,stats.alive,s.ending],[0,0,false,'exhaustion'])
})
test('the same uninterrupted trip crosses jog, heavy steps, and the hard floor',()=>{
  const {s,w,p,stats}=yard(30)
  moveZone(w.player,'yard',[-810,1500],0)
  const onset=walkAt(p,stats)
  let jog=false,walk=false
  w.player.go([riverX(3720),1190])
  assert.equal(hurry(s,p),true)
  for(let i=0;i<2400&&!p.recovery;i++){
    w.player.tick(1/20)
    advanceLife(s,w,1/20)
    if(p.running&&p.fatigue>.5&&p.wind>.4)jog=true
    if(!p.running&&p.walking&&stats.energy<=onset&&p.fatigue>.8)walk=true
    if(!p.walking)break
  }
  assert.ok(jog&&walk&&p.recovery,JSON.stringify({jog,walk,energy:stats.energy,x:p.x,y:p.y}))
  assert.equal(stats.energy,1)
  assert.ok(stats.alive)
})
test('a legacy save at zero cannot retroactively kill a living player',()=>{
  const {s,w}=yard()
  const save=structuredClone(checkpoint(s,w,{box:{},soup:{}},{}))
  delete save.energyReserve
  save.estate.people.zhou.energy=0
  const world=restoreWorld(save)
  tick(save.estate,world,2)
  assert.ok(world.player.person.recovery)
  assert.equal(save.estate.people.zhou.energy,1)
})
