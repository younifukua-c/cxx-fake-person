import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance} from '../src/core/estate.js'
import {initLife,hurry,advanceLife} from '../src/core/daily-life.js'
import {energyLimit,tenMetres,regain,fellingCost,jogCost,sprintCost} from '../src/core/stamina.js'
import {advanceNeeds} from '../src/core/body-needs.js'
import {spendEnergy} from '../src/core/provisions.js'
import {exertion} from '../src/core/exertion.js'
import {applyNature} from '../src/core/nature.js'
import {bodyControls,setPersonControl} from '../src/core/person-controls.js'
import {moveZone} from '../src/core/grounds.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'

function game(seed=0){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  const p=w.player.person
  return {s,w,p,stats:s.people[p.id]}
}

test('time without work consumes food and water, never a second energy bill',()=>{
  const {s,stats}=game()
  const {energy,full,water}=stats
  advance(s,60)
  assert.equal(stats.energy,energy)
  assert.ok(stats.full<full&&stats.water<water)
})

test('same easy route at low reserves recovers, even with tired legs',()=>{
  for(const seed of [0,1,2]){
    const {s,w,p,stats}=game(seed)
    moveZone(w.player,'yard',[535,487],0)
    Object.assign(stats,{energy:6,fatigue:73})
    assert.ok(w.player.go([949,478]))
    for(let i=0;i<900&&p.walking;i++){
      const before=stats.energy
      w.tick(1/60)
      advanceLife(s,w,1/60)
      assert.ok(stats.energy>=before&&!p.recovery)
    }
    assert.ok(!p.walking&&p.pace>400&&stats.energy>6&&stats.fatigue<73)
  }
})

test('mixed gait distance is paid exactly once even if stopping before the next life tick',()=>{
  const {s,w,p,stats}=game()
  stats.energy=60
  Object.assign(p,{runTravel:tenMetres,sprintTravel:tenMetres,running:false})
  exertion(s,w,p,.2)
  assert.ok(Math.abs(stats.energy-(60-jogCost-sprintCost))<1e-9)
  assert.equal(p.runTravel+p.sprintTravel,0)
  const before=stats.energy
  p.active={task:'chop'}
  exertion(s,w,p,1)
  assert.equal(stats.energy,before)
  assert.ok(fellingCost>sprintCost&&sprintCost>jogCost*10)
})

test('recovery increases from walking to standing, sitting, then sleeping and respects personal limits',()=>{
  const {s,w,p,stats}=game()
  const sample=(activity)=>{
    stats.energy=30
    if(activity==='sleep'){
      p.bed={at:s.minute}
      advance(s,1.5)
    }else{
      p.walking=activity==='walk'
      if(activity==='sit'){p.seat='dining-1';p.gait.seat=1}
      exertion(s,w,p,1)
    }
    advanceNeeds(s,[p],1)
    return stats.energy-30
  }
  const [walk,stand,sit,sleep]=['walk','stand','sit','sleep'].map(sample)
  assert.ok(walk>0&&walk<stand&&stand<sit&&sit<sleep)
  regain(stats,'sleep',500)
  assert.equal(stats.energy,energyLimit(stats))
  stats.energy=0
  regain(stats,'sleep',500)
  assert.equal(stats.energy,0)
})

test('a full daylight jog uses the same points per metre, trained runners can keep going',()=>{
  for(let seed=0;seed<5;seed++){
    const {s,w,p}=game(seed)
    const hunter=w.all.find(q=>q.nature.career==='hunter')
    assert.ok(hunter)
    const limits=[]
    for(const actor of [p,hunter]){
      s.minute=s.life.bodyMinute=325
      const body=s.people[actor.id],capacity=energyLimit(body)
      limits.push(capacity)
      actor.walking=true
      assert.ok(hurry(s,actor))
      const start=body.energy
      // Fourteen hours at the daily clock, 1.4 km, split into 560 seconds.
      let distance=0
      for(let i=0;i<560&&actor.running;i++){
        const step=tenMetres/4
        actor.pace+=step
        actor.runTravel=step
        distance+=step
        s.minute+=1.5
        advanceNeeds(s,[actor],1)
        exertion(s,w,actor,1)
      }
      assert.ok(Math.abs(start-body.energy-jogCost*distance/tenMetres)<1e-7)
      if(actor===hunter)assert.ok(actor.running&&body.energy>15&&distance===140*tenMetres)
      else assert.ok(!actor.running&&body.energy<20&&!actor.recovery)
    }
    assert.ok(limits[1]>limits[0])
  }
})

test('career and manual adjustments round trip without stacking or losing capped endurance',()=>{
  const {s,w,p,stats}=game()
  const set=(key,value)=>assert.ok(setPersonControl(s,p,key,value))
  set('career','none')
  set('endurance',95)
  set('career','hunter')
  assert.equal(stats.endurance,100)
  set('energy',999)
  const cap=energyLimit(stats)
  assert.ok(cap>100)
  assert.equal(bodyControls(s,p).find(r=>r.key==='energy').max,cap)
  const save=structuredClone(checkpoint(s,w,{box:{},soup:{}},{}))
  restoreWorld(save)
  assert.equal(save.estate.people[p.id].energy,cap)
  set('career','none')
  assert.equal(stats.endurance,95)
  assert.equal(stats.energy,energyLimit(stats))
  set('endurance',10)
  applyNature(p,stats)
  assert.equal(stats.endurance,10)
  assert.equal(stats.energy,energyLimit(stats))
  spendEnergy(stats,200)
  assert.equal(stats.energy,1)
})
