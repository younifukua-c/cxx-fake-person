import test from 'node:test'
import assert from 'node:assert/strict'
import {household} from '../src/core/household.js'
import {estate,decision,advance,dawn,depart} from '../src/core/estate.js'
import {members,condition,assign,build,feed,goods,price,transact} from '../src/core/provisions.js'
import {attackChance,inspectSite,compareBoots,question} from '../src/core/inquiry.js'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {tripIssue,travel} from '../src/core/expeditions.js'
import {practice} from '../src/core/fieldwork.js'
import {volume,perception} from '../src/core/senses.js'
import {learn,lookAt} from '../src/ui/findings.js'
import {forecast,prepare,hazards,weatherLoss} from '../src/core/weather.js'
import {handling} from '../src/core/handling.js'
import archive from '../src/stories/archive.json' with {type:'json'}
import {existsSync} from 'node:fs'

const house=seed=>household(seed,{zhou:{traits:[]}})
const go=(seed=0,answer='admit')=>{
  const s=estate(house(seed))
  decision(s,answer)
  return s
}
test('a new day begins at 09:00 and admission only pays once',()=>{
  const s=estate(house(0))
  assert.deepEqual([s.day,s.minute,s.guest],[1,540,'waiting'])
  assert.deepEqual(members(s),['zhou','dad','mom'])
  assert.equal(assign(s,'gu','watch'),false)
  assert.ok(decision(s,'admit'))
  assert.equal(decision(s,'admit'),false)
  assert.equal(decision(s,'leave'),false)
  assert.equal(s.stock.cash,350)
  assert.equal(members(s).length,4)
})
test('an unanswered visitor departs overnight without a fee, refusal or invented discovery',()=>{
  const s=estate(house(0))
  const {cash}=s.stock
  const result=dawn(s)
  assert.deepEqual([s.day,s.guest,s.people.gu.home,s.stock.cash],[2,'leave',false,cash])
  assert.equal(s.discoveries.includes('shut'),false)
  assert.equal(s.discoveries.includes('ranger'),false)
  assert.equal(result.lines.some(r=>r.id==='gu'),false)
  assert.equal(decision(s,'admit'),false)
  dawn(s)
  assert.equal(s.journal.filter(r=>r.kind==='leave').length,1)
})
test('plots and skills gate the roster, no crop income without a real bed',()=>{
  const s=go(1,'refuse')
  assert.equal(assign(s,'zhou','grow'),false)
  assert.equal(assign(s,'dad','cook'),false)
  assert.equal(assign(s,'mom','cook'),true)
  assert.ok(build(s,'garden'))
  assert.equal(build(s,'garden'),false)
  assert.equal(build(s,'well'),false)
  s.stock.wood=9
  for(const k of ['well','coop'])assert.ok(build(s,k))
  assert.equal(s.stock.wood,0)
  assert.ok(assign(s,'zhou','raise'))
  assert.ok(assign(s,'dad','pump'))
  assert.ok(assign(s,'mom','grow'))
  s.stock.water=0
  const c=dawn(s)
  assert.deepEqual(c.lines.map(r=>r.job),['pump','grow','raise'])
  assert.equal(c.delta.water,3)
  assert.equal(c.lines.find(row=>row.job==='grow').missed,true)
  assert.equal(c.delta.food??0,0)
  assert.ok(s.discoveries.includes('harvest'))
  assert.equal(s.discoveries.includes('planting'),false)
  assert.deepEqual([s.day,s.minute],[2,420])
})
test('traders can run out of goods, visits recur and do not mint money',()=>{
  const s=go()
  for(const k of Object.keys(goods).filter(k=>k!=='cash')){
    assert.ok(price(s,k,true)>=price(s,k,false))
  }
  assert.ok(transact(s,'clock',true))
  const before=structuredClone(s)
  assert.equal(transact(s,'clock',true),false)
  assert.equal(transact(s,'cash',true),false)
  assert.deepEqual(s,before)
  assert.ok(transact(s,'clock',false))
  assert.equal(s.stock.clock,0)
  const missed=go(2,'refuse')
  assert.equal(missed.trader,null)
  dawn(missed)
  assert.ok(missed.trader)
})
test('one expedition per site, isolated or unfit companions cannot join, guards protect loot',()=>{
  const s=go()
  const args=['pine','chop',['zhou','dad'],'guard']
  assert.equal(tripIssue(s,'pine','chop',['dad'],'guard'),'guard')
  assert.equal(tripIssue(s,'pine','chop',['gu','gu'],'assist'),'crew')
  assert.ok(assign(s,'gu','isolate'))
  assert.equal(assign(s,'dad','isolate'),false)
  assert.equal(assign(s,'zhou','isolate'),false)
  assert.equal(tripIssue(s,'pine','chop',['gu'],'assist'),'absent')
  assert.equal(travel(s,...args,'steady').amount.wood,7)
  assert.equal(s.minute,660)
  assert.equal(travel(s,...args,'steady'),undefined)
  assert.equal(s.stock.wood,12)
  advance(s,707)
  assert.equal(s.minute,1367)
  assert.equal(tripIssue(s,'lake','hunt',['dad'],'assist'),'late')
  dawn(s);s.stock.ammo=0
  assert.equal(tripIssue(s,'lake','hunt',['dad'],'assist'),'ammo')
  assert.deepEqual(s.explored,[])
  let caught=false
  for(let seed=0;seed<35;seed++){
    const a=go(seed),b=structuredClone(a)
    const crew=['zhou','gu']
    const x=travel(a,'ford','search',crew,'assist','steady')
    const y=travel(b,'ford','search',crew,'guard','steady')
    if(x.lost){assert.ok(y.caught&&!y.lost);caught=true;break}
  }
  assert.ok(caught)
})
test('fieldwork only awards completed actions, never twice or on the wrong route',()=>{
  const s=go()
  s.minute=420
  const crew=['zhou']
  assert.equal(practice(s,{crew:['mom'],region:'pine',task:'chop'}),null)
  assert.equal(practice(s,{crew,region:'lake',task:'invalid'}),null)
  for(const [region,task] of [['pine','chop'],['lake','hunt'],['ford','search']]){
    const trial=practice(s,{region,task,crew})
    assert.equal(trial.reward(),undefined)
    if(task==='search'){
      assert.ok(trial.mark(0))
      assert.equal(trial.mark(0),false)
      assert.ok(trial.mark(2))
    }else for(let i=0;i<trial.rounds;i++)assert.ok(trial.mark(trial.target()))
    assert.equal(trial.mark(0),false)
    const plain=travel(structuredClone(s),region,task,crew,'assist','steady')
    const worked=travel(s,region,task,crew,'assist','steady',trial)
    for(const [key,n] of Object.entries(trial.reward()))assert.equal(worked.amount[key],(plain.amount[key]||0)+n)
    assert.equal(travel(s,region,task,crew,'assist','steady',trial),undefined)
  }
  assert.equal(s.stock.ammo>=3,true)
})
test('rest, rations, condition and permanent famine ending',()=>{
  const s=go(1,'refuse'),p=s.people.zhou
  p.energy=5;p.full=12
  assert.ok(condition(p)<.6)
  assert.ok(feed(s,'zhou','food'))
  assert.equal(p.full,54)
  assert.equal(feed(s,'zhou','med'),false)
  dawn(s);assert.equal(p.energy,73)
  p.rations=false
  for(let i=0;i<5&&!s.ending;i++)dawn(s)
  assert.equal(s.ending,'famine')
  const day=s.day
  assert.equal(dawn(s),undefined)
  assert.equal(s.day,day)
})
test('facing and distance attenuate sight, shots reach further than steps',()=>{
  const eye={x:0,y:0,heading:0}
  assert.equal(perception(eye,{x:500,y:0},1),1)
  assert.equal(perception(eye,{x:-500,y:0},1),0)
  assert.equal(perception(eye,{x:-500,y:0},0),1)
  assert.ok(perception(eye,{x:-190,y:0},1)>0)
  assert.ok(volume(.6,'gun')>volume(.6,'help'))
  assert.equal(volume(1,'steps'),0)
  assert.ok(volume(.8,'help')<volume(.3,'help'))
})
test('local ratio, isolation and the night watch change the same seeded event',()=>{
  assert.equal(attackChance(3,1,1),.9)
  assert.ok(attackChance(1,2,1)>attackChance(1,1,1))
  assert.equal(attackChance(2,0,1),0)
  const s=go(),guard=go(),alone=go()
  assert.ok(assign(guard,'zhou','watch'));guard.watch='bed'
  assert.ok(assign(alone,'gu','isolate'))
  assert.equal(dawn(s).outcome,'missing')
  assert.equal(dawn(guard).outcome,'hurt')
  assert.equal(dawn(alone).outcome,'quiet')
  assert.equal(s.people.dad.alive,false)
  assert.equal(s.stock.ammo,3)
  assert.deepEqual(s.cases[0].heard.map(e=>e.type),['steps','help','gun'])
  const store=go(4);store.watch='store';assign(store,'zhou','watch')
  assert.equal(dawn(store).amount,0)
  assert.ok(dawn(go(4)).amount>0)
})
test('testimony and evidence are gated separately, finding a clock later never retimes a case',()=>{
  const s=go(),c=dawn(s)
  assert.equal(compareBoots(s,c,'gu'),false)
  assert.equal(question(s,1,'dad'),false)
  assert.equal(c.accounts.gu.asked,0)
  assert.ok(question(s,1,'gu'))
  assert.ok(question(s,1,'gu'))
  assert.notEqual(c.accounts.gu.place,c.accounts.gu.repeat)
  assert.ok(inspectSite(c))
  assert.ok(compareBoots(s,c,'gu'))
  assert.equal(c.accounts.gu.tread,c.track)
  assert.equal(compareBoots(s,c,'gu'),false)
  s.clock=true
  assert.equal(c.clock,false)
})
test('restore preserves testimony, trait composition, losses, paid room and searched chest',()=>{
  const w=house(0),s=estate(w),props=handling(w)
  const memory=w.people.gu.person.memory
  memory.say('family');memory.notice('screen');memory.say('contact');memory.say('sign')
  assert.ok(w.admit());decision(s,'admit')
  props.box.taken=true
  dawn(s);question(s,1,'gu')
  const data=JSON.parse(JSON.stringify(checkpoint(s,w,props,{completed:1})))
  const restored=restoreWorld(data)
  assert.deepEqual(restored.people.gu.person.memory.snapshot(),memory.snapshot())
  assert.deepEqual(restored.people.gu.person.traits,w.people.gu.person.traits)
  assert.equal(restored.people.dad.person.absent,true)
  assert.equal(restored.admit(),false)
  assert.equal(data.box,true);assert.equal(data.estate.cases[0].accounts.gu.asked,1)
  assert.equal(data.estate.stock.cash,350)
  assign(s,'gu','isolate');syncPeople(s,w)
  assert.ok(w.people.gu.person.absent)
})
test('saving mid-walk resumes residents from the same spot without moving them back to the door',()=>{
  const w=house(0),s=estate(w),props=handling(w)
  w.people.gu.person.memory.say('sign')
  assert.ok(w.admit());decision(s,'admit')
  w.tick(3)
  const snap=checkpoint(s,w,props,{})
  const restored=restoreWorld(JSON.parse(JSON.stringify(snap)))
  for(const id of ['gu','dad','mom']){
    const a=w.people[id].person,b=restored.people[id].person
    assert.deepEqual([a.x,a.y,a.heading,a.seat||null],[b.x,b.y,b.heading,b.seat||null])
  }
  restored.tick(12)
  assert.equal(restored.people.gu.location(),'dining')
  delete snap.activities
  assert.doesNotThrow(()=>restoreWorld(snap))
})
test('discovery requires actual clues and archive artwork exists',()=>{
  const w=house(0),s=estate(w),p=w.people.gu.person
  learn(s,p,'hello');lookAt(s,p,'hand','palms')
  assert.ok(!s.discoveries.includes('confusion')&&!s.discoveries.includes('six'))
  p.memory.say('family');p.memory.notice('screen');p.memory.say('contact')
  learn(s,p,'contact')
  assert.ok(s.discoveries.includes('phone'))
  const seen=new Set()
  for(const tab of Object.values(archive))for(const [key,[name,text,asset]] of Object.entries(tab.entries)){
    assert.ok(name&&text&&!seen.has(key))
    seen.add(key)
    const file=/^\d$/.test(asset)?'seasons':asset
    assert.ok(existsSync(new URL('../public/art/'+file+'.webp',import.meta.url)))
  }
})
test('weather rotates on each even day, preparing charges once and prevents the overnight loss',()=>{
  const s=go(1,'refuse')
  assert.equal(forecast(s),undefined)
  s.stock.wood=7
  const seen=new Set()
  for(const day of [2,4,6]){
    s.day=day;s.weather=forecast(s)
    const h=s.weather.id
    assert.ok(!seen.has(h))
    seen.add(h)
    const other=structuredClone(s)
    assert.ok(prepare(s))
    const prepared=structuredClone(s)
    assert.equal(prepare(s),false)
    assert.equal(weatherLoss(s).prepared,true)
    assert.deepEqual(s,prepared)
    weatherLoss(other)
    for(const [k,n] of Object.entries(hazards[h].loss||{})){
      assert.equal(other.stock[k],Math.max(0,s.stock[k]-n))
    }
    if(h==='frost')assert.equal(other.people.zhou.energy,s.people.zhou.energy-20)
  }
})
test('fatigue requires rotation, withholding rations changes exertion',()=>{
  const s=go(1,'refuse')
  assign(s,'dad','watch')
  s.people.dad.rations=false
  const energy=s.people.dad.energy
  dawn(s)
  assert.equal(s.people.dad.energy,energy-22)
  assert.ok(s.people.dad.full<s.people.zhou.full)
  s.people.dad.energy=20
  dawn(s)
  assert.equal(s.people.dad.job,'rest')
})
test('day seven evacuation checks current residents, a detained mimic stays behind',()=>{
  const s=go()
  assert.equal(depart(s),false)
  s.day=7
  const safe=structuredClone(s)
  assign(safe,'gu','isolate')
  assert.ok(depart(safe));assert.equal(safe.ending,'rescue')
  assert.ok(depart(s));assert.equal(s.ending,'stowaway')
  assert.equal(depart(s),false)
  const time=safe.minute
  advance(safe,10)
  assert.equal(safe.minute,time)
})
