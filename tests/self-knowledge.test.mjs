import assert from 'node:assert/strict'
import {test} from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {initLife} from '../src/core/daily-life.js'
import {setPersonControl} from '../src/core/person-controls.js'
import {dimensions,readSelf,noteExperience,reflectOnSelf,mirrorImpression} from '../src/core/self-knowledge.js'
import {inPersonOpinion,neighborOpinion} from '../src/core/self-opinion.js'
import {stops} from '../src/core/room.js'
import {bathroomEntry} from '../src/core/estate-layout.js'
import {familyBasin,primaryLanding} from '../src/core/wash-layout.js'
import {remember} from '../src/core/recollections.js'
import {choicesFor} from '../src/core/conversation.js'
import {village} from '../src/core/neighbours.js'
import {selfRadar} from '../src/ui/self-radar.js'
import {visitMirror} from '../src/ui/self-talk.js'
import {placeOptions} from '../src/ui/place-options.js'

function game(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const me=w.player.person,dad=w.people.dad.person
  const set=(key,value,p=me)=>assert.ok(setPersonControl(s,p,key,value),key)
  const at=([x,y],p=me)=>Object.assign(p,{zone:'hall',x,y})
  return {s,w,me,dad,set,at,axis:key=>readSelf(s,me).find(r=>r.key===key)}
}
const snapshot=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))

test('六维初始未知，无真实坐标、标签或无障碍旁路，智商 120 与 121 分界',()=>{
  const {s,me,set,axis}=game()
  set('iq',120)
  const before=selfRadar(s,me,false),saved=structuredClone(s)
  assert.equal(readSelf(s,me).length,6)
  assert.ok(readSelf(s,me).every(f=>f.band==='unknown'&&!f.radius&&!('value' in f)))
  assert.deepEqual(saved,s)
  for(const key of dimensions)set(key,63)
  assert.equal(selfRadar(s,me,false),before)
  assert.notEqual(selfRadar(s,me,true),before)
  assert.ok(readSelf(s,me,true).every(f=>f.value===63))
  set('iq',121)
  assert.equal(axis('iq').value,121)
  assert.equal(readSelf(s,me).filter(row=>'value' in row).length,1)
  set('iq',120)
  assert.equal(axis('iq').band,'unknown')
})

test('只能当面评价，亲人护短、奉承和委婉的偏高评价不能充作实话',()=>{
  function answer(honesty,family,politeness){
    const {s,me,dad,set,at,axis}=game()
    set('looks',15)
    set('honesty',honesty,dad)
    set('family',family,dad)
    set('politeness',politeness,dad)
    assert.ok(choicesFor(s,me,dad,{room:true}).some(row=>row.id==='life-assess'))
    assert.equal(inPersonOpinion(s,me,dad,'looks'),undefined)
    assert.equal(axis('looks').band,'unknown')
    at([me.x+30,me.y],dad)
    assert.ok(inPersonOpinion(s,me,dad,'looks'))
    const state=s.people[me.id].selfKnowledge.looks
    return {estimate:state.estimate,honest:state.voices.dad.honest}
  }
  const fair=answer(95,95,90)
  assert.ok(fair.honest)
  for(const args of [[25,12,19],[70,92,32],[70,35,95]]){
    const biased=answer(...args)
    assert.ok(biased.estimate>fair.estimate)
    assert.ok(!biased.honest)
  }
})

test('四位不同诚实者与本人经验逐项解锁，避免重复来电、陌生人和跨日刷人数，存读保持',()=>{
  const {s,w,me,at,set,axis}=game()
  set('looks',94)
  const callers=[...village.values()].filter(n=>n.flaw==='check').slice(0,4)
  at(stops.phone)
  assert.equal(neighborOpinion(s,me,callers[0].id,'looks'),undefined)
  const ask=n=>neighborOpinion(s,me,n.id,'looks')
  for(const n of callers){
    ;(s.life.calls??={})[n.id]={status:'received',person:n,trust:60}
    assert.ok(ask(n))
    if(n!==callers[3])assert.equal(axis('looks').value,undefined)
    if(n===callers[2]){
      s.day++
      assert.ok(ask(n))
      at(bathroomEntry.at)
      assert.equal(mirrorImpression(s,me),false,'站在门外还没有照镜子')
      at(bathroomEntry.mirror)
      assert.ok(mirrorImpression(s,me))
      assert.equal(axis('looks').value,undefined)
      at(stops.phone)
    }
  }
  assert.equal(axis('looks').value,94)
  assert.equal(axis('looks').band,'known')
  assert.equal(axis('strength').band,'unknown')
  const save=snapshot(s,w),loaded=restoreWorld(save)
  assert.deepEqual(readSelf(save.estate,loaded.player.person),readSelf(s,me))
  at(bathroomEntry.at)
  assert.equal(neighborOpinion(s,me,callers[0].id,'strength'),undefined)
})

test('四位如实评价仍须亲身感受，静止时反复思考不解锁',()=>{
  const {s,me,set,at,axis}=game()
  at(stops.phone)
  set('endurance',80)
  for(const n of [...village.values()].filter(v=>v.flaw==='check').slice(0,4)){
    ;(s.life.calls??={})[n.id]={status:'received',person:n,trust:55}
    assert.ok(neighborOpinion(s,me,n.id,'endurance'))
  }
  const before=structuredClone(s)
  for(let i=0;i<10;i++){
    assert.doesNotMatch(reflectOnSelf(s,me),/\d/)
    noteExperience(s,me)
  }
  assert.deepEqual(s,before)
  assert.equal(axis('endurance').value,undefined)
  me.runStart=s.people[me.id].energy+3
  noteExperience(s,me)
  assert.equal(axis('endurance').value,80)
})

test('容貌突出时镜像与赞美相互印证，前后顺序均可，不能增加真实值、票数或重复刷加成',()=>{
  for(const mirrorFirst of [false,true]){
    const {s,me,dad,set,at,axis}=game()
    set('looks',98)
    set('honesty',99,dad)
    at(bathroomEntry.mirror)
    at([me.x+26,me.y],dad)
    const mirror=()=>mirrorImpression(s,me)
    const praise=()=>inPersonOpinion(s,me,dad,'looks')
    const [first,second]=mirrorFirst?[mirror,praise]:[praise,mirror]
    assert.ok(first())
    const entry=s.people[me.id].selfKnowledge.looks
    assert.ok(!entry.reinforced)
    const before=entry.estimate
    assert.ok(second())
    assert.ok(entry.reinforced&&entry.estimate>before)
    const once=structuredClone(entry)
    mirror()
    praise()
    assert.deepEqual(entry,once)
    assert.equal(Object.keys(entry.voices).length,1)
    assert.equal(axis('looks').value,undefined)
    assert.equal(readSelf(s,me,true).find(row=>row.key==='looks').value,98)
  }
})

test('听见动静、核验约定、搬运、聊天分别计入，思考一次只回顾一件事',()=>{
  const {s,me,axis}=game()
  remember(s,me.id,null,'脚步声','heard')
  remember(s,me.id,'dad','核对通过','check')
  assert.match(reflectOnSelf(s,me),/线索/)
  assert.ok(axis('iq').experienced)
  assert.ok(!axis('hearing').experienced)
  assert.match(reflectOnSelf(s,me),/耳力/)
  Object.assign(me,{feedCarry:'hay',walking:true})
  noteExperience(s,me)
  assert.ok(axis('strength').experienced)
  me.exchange={phase:1}
  noteExperience(s,me)
  assert.ok(axis('warmth').experienced)
  assert.ok(!axis('looks').experienced)
})

test('主卫照镜走到主卫盆前，公卫有人也能完成自评，两面镜当日不重复叠加',()=>{
  const {s,w,me,axis,at}=game()
  at(primaryLanding(true))
  s.life.plan.indoor={id:'dad'}
  let saves=0
  visitMirror(s,w,w.player.go,{stowCamera:()=>true,save:()=>saves++,note(){}},'primary')
  assert.deepEqual(me.goal,familyBasin.at)
  for(let i=0;i<480;i++)w.tick(1/60)
  assert.equal(saves,1)
  assert.ok(axis('looks').experienced)
  const state=structuredClone(s.people[me.id].selfKnowledge)
  s.life.plan.primaryQueue=['mom']
  assert.equal(mirrorImpression(s,me,'primary'),false)
  delete s.life.plan.indoor
  assert.equal(mirrorImpression(s,me),false)
  at(bathroomEntry.mirror)
  assert.ok(mirrorImpression(s,me))
  assert.deepEqual(s.people[me.id].selfKnowledge,state)
})

test('室内照镜必须亲自走到并看完，途中取消、被人占用、同日重复都不叠加',()=>{
  const {s,w,me,axis}=game()
  const options=id=>placeOptions(id,s.life,me,{}).some(item=>item.id==='mirror')
  assert.ok(options('bathVanity'))
  assert.ok(!options('indoor'))
  assert.ok(!options('shed'))
  assert.equal(mirrorImpression(s,me),false)
  let saves=0
  const look=()=>visitMirror(s,w,w.player.go,{stowCamera:()=>true,save:()=>saves++,note(){}})
  const tick=()=>{for(let i=0;i<480;i++)w.tick(1/60)}
  look()
  assert.ok(me.walking)
  w.player.stop()
  tick()
  assert.equal(saves,0)
  assert.equal(axis('looks').band,'unknown')
  look()
  tick()
  assert.equal(saves,1)
  const stats=s.people[me.id]
  assert.ok(axis('looks').experienced)
  const state=structuredClone(stats.selfKnowledge)
  mirrorImpression(s,me)
  assert.deepEqual(stats.selfKnowledge,state)
  s.day++
  s.life.plan.indoor={id:'dad'}
  assert.equal(mirrorImpression(s,me),false)
  assert.deepEqual(stats.selfKnowledge,state)
})
