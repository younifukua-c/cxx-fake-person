import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {applyNature,strideFactor} from '../src/core/nature.js'
import {energyLimit,regain,jogCost,sprintCost,fellingCost} from '../src/core/stamina.js'
import {spendEnergy} from '../src/core/provisions.js'
import {setPersonControl} from '../src/core/person-controls.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {daysPerYear} from '../src/core/aging.js'
import {advanceNeeds} from '../src/core/body-needs.js'

function household(seed=0){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  return {w,s,player:w.player.person,hunter:w.people.dad.person}
}

function sample(s,p,age){
  const stats=s.people[p.id]
  applyNature(p,stats,age)
  stats.energy=10
  regain(stats,'stand',1)
  return {limit:energyLimit(stats),rate:stats.energy-10,pace:strideFactor(p),
    strength:stats.strength,endurance:stats.endurance}
}

test('45 岁猎人的上限和恢复远超 20 岁主角，70 岁相近，80 岁低于主角',()=>{
  for(let seed=0;seed<64;seed++){
    const {s,player,hunter}=household(seed)
    const adult=sample(s,player,20),trained=sample(s,hunter,45)
    const older=sample(s,hunter,70),elder=sample(s,hunter,80)
    assert.ok(trained.limit>1.4*adult.limit&&trained.rate>1.4*adult.rate)
    assert.ok(trained.strength>1.4*adult.strength)
    assert.equal(older.strength,adult.strength)
    assert.ok(Math.abs(older.limit-adult.limit)<=5)
    assert.ok(Math.abs(older.rate-adult.rate)<.05*adult.rate)
    assert.ok(elder.limit<adult.limit-10&&elder.rate<.9*adult.rate)
    assert.ok(elder.strength<adult.strength)
  }
})

test('同样坐下休息，训练加快肌肉恢复，睡意不会跟着体能变化',()=>{
  const {s,player,hunter}=household()
  const actors=[player,hunter]
  for(const p of actors){
    Object.assign(s.people[p.id],{fatigue:60,sleepiness:35})
    Object.assign(p,{walking:false,active:null,holding:false,seat:'chair',task:'rest'})
    p.gait={seat:1}
  }
  advanceNeeds(s,actors,1)
  const a=s.people[player.id],b=s.people[hunter.id]
  assert.ok(a.fatigue<58&&(60-b.fatigue)>1.4*(60-a.fatigue))
  assert.equal(a.sleepiness,b.sleepiness)
})

test('从 20 到 95 岁每天检查力量、步幅、耐力及恢复，生日不跳变，职业技能不丢失',()=>{
  const {s,hunter}=household()
  const skills=hunter.nature.skills
  let last=sample(s,hunter,20)
  for(let day=1;day<=75*daysPerYear;day++){
    const age=20+day/daysPerYear
    const now=sample(s,hunter,age)
    assert.equal(hunter.nature.age,Math.floor(age))
    assert.equal(hunter.nature.exactAge,age)
    assert.ok(now.strength<last.strength&&last.strength-now.strength<.005)
    assert.ok(now.pace<last.pace&&last.pace-now.pace<.00003)
    assert.ok(now.endurance<=last.endurance&&last.endurance-now.endurance<.008)
    assert.ok(now.rate<last.rate&&last.rate-now.rate<.00003)
    assert.ok(now.limit<=last.limit&&last.limit-now.limit<=1)
    last=now
  }
  assert.deepEqual(hunter.nature.skills,skills)
})

test('切换职业和年龄不会改变同样的运动开销，也不会反复叠加职业加成',()=>{
  const {s,player,hunter}=household()
  const stats=s.people[player.id]
  const initial=sample(s,player,20)
  stats.tuning={career:'hunter'}
  const trained=sample(s,player,45)
  assert.equal(trained.strength,sample(s,hunter,45).strength)
  for(const age of [45,70.25,80,95,20,45]){
    sample(s,player,age)
    for(const cost of [jogCost,sprintCost,fellingCost]){
      stats.energy=40
      spendEnergy(stats,cost)
      assert.equal(stats.energy,40-cost)
    }
  }
  assert.deepEqual(sample(s,player,45),trained)
  delete stats.tuning
  assert.deepEqual(sample(s,player,20),initial)
})

test('手动调整耐力后跨年和恢复进度均按同一底值结算',()=>{
  const {w,s,hunter}=household()
  const stats=s.people[hunter.id]
  assert.ok(setPersonControl(s,hunter,'endurance',84))
  const at45=sample(s,hunter,45)
  assert.equal(at45.endurance,84)
  const saved=structuredClone(checkpoint(s,w,{box:{},soup:{}},{}))
  const restored=restoreWorld(saved).people[hunter.id].person
  const later=sample(s,hunter,53.25)
  assert.ok(later.endurance<84)
  assert.deepEqual(sample(saved.estate,restored,53.25),later)
  assert.deepEqual(sample(s,hunter,45),at45)
  assert.equal(stats.endurance,84)
})
