import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Group,Vector3} from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,newMorning} from '../src/core/daily-life.js'
import {restoreWorld,checkpoint} from '../src/core/checkpoint.js'
import {setPersonControl} from '../src/core/person-controls.js'
import {daysPerYear,ageOnDay,ageYears,earlyRoutine,greyFraction,backPitch} from '../src/core/aging.js'
import {moveZone} from '../src/core/grounds.js'

const imports={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(imports[id]??id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
hook.deregister()

function home(){
  const w=newHousehold(51,true),s=estate(w)
  initLife(s,w)
  return {s,w}
}

test('新开局一家三人的年龄，过夜、跨年和读档沿用同一时间起点',()=>{
  const {s,w}=home()
  const family=['zhou','dad','mom'].map(id=>w.people[id].person)
  const names=family.map(p=>p.profile.identity.name)
  assert.deepEqual(family.map(ageYears),[20,45,45])
  for(const day of [2,daysPerYear,daysPerYear+1,daysPerYear*10+103]){
    s.day=day
    newMorning(s,w)
    for(const [i,p] of family.entries()){
      const years=(i?45:20)+(day-1)/daysPerYear
      assert.equal(ageYears(p),years)
      assert.equal(p.profile.identity.age,Math.floor(years))
      assert.equal(p.profile.identity.name,names[i])
    }
    const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
    const restored=restoreWorld(save)
    for(const p of family){
      const actor=restored.people[p.id].person
      assert.equal(ageYears(actor),ageYears(p))
      assert.equal(save.estate.people[p.id].endurance,s.people[p.id].endurance)
      assert.equal(actor.nature.career,p.nature.career)
    }
  }
})

test('人物参数以编辑日为基准，非年龄编辑不会重置生日，年龄有界',()=>{
  const {s,w}=home(),p=w.people.mom.person
  s.day=921
  assert.ok(setPersonControl(s,p,'age',60))
  assert.equal(ageYears(p),60)
  s.day+=5
  newMorning(s,w)
  assert.ok(setPersonControl(s,p,'caution',64))
  assert.equal(ageYears(p),60+5/daysPerYear)
  assert.equal(p.nature.caution,64)
  assert.equal(ageOnDay(45,daysPerYear+1,{age:59}),60)
  assert.equal(ageOnDay(45,daysPerYear*100),95)
  assert.equal(ageOnDay(8,0),8)
})

test('灰发接近每五年翻倍，白发上限不截断身姿变化，逐日无跳变',()=>{
  assert.equal(greyFraction(20),0)
  assert.ok(Math.abs(greyFraction(45)-.06)<.002)
  assert.ok(Math.abs(greyFraction(60)-.5)<.002)
  assert.equal(greyFraction(65),1)
  assert.equal(greyFraction(95),1)
  for(let i=1;i<=87*daysPerYear;i++){
    const age=8+i/daysPerYear,prev=8+(i-1)/daysPerYear
    const grey=greyFraction(age)-greyFraction(prev),bend=backPitch(age)-backPitch(prev)
    assert.ok(grey>=0&&grey<.00039)
    assert.ok(bend>=0&&bend<.00003)
    const rise=years=>earlyRoutine({nature:{age:years}})
    assert.ok(rise(age)>=rise(prev)&&rise(age)-rise(prev)<.00021)
  }
  assert.ok(backPitch(80)>backPitch(65))
})

test('真实站姿骨架逐岁前倾、抬眼补偿，脚底位置不变且逐帧不累加',()=>{
  const h=newHousehold(51,true).player,p=h.person
  moveZone(h,'yard',[310,138],0)
  let initial
  for(let age=20;age<=95;age++){
    const rig=actorRig(new Group(),'zhou')
    p.nature={age}
    rig.update(p,0)
    const lean=rig.spine.rotation.x,neck=rig.head.rotation.x
    const feet=rig.limbs.map(l=>l.boot.getWorldPosition(new Vector3()).toArray())
    initial??={lean,neck,feet}
    assert.ok(Math.abs(lean-initial.lean-backPitch(age))<1e-6,age+' lean')
    assert.ok(Math.abs(neck-initial.neck+.6*backPitch(age))<1e-6,age+' neck')
    assert.deepEqual(feet,initial.feet)
    rig.update(p,0)
    assert.equal(rig.spine.rotation.x,lean)
  }
})
