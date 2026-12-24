import test from 'node:test'
import assert from 'node:assert/strict'
import {estate,decision} from '../src/core/estate.js'
import {initLife,takeMeal,tablePlace,advanceLife} from '../src/core/daily-life.js'
import {newHousehold} from '../src/core/household.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {travel} from '../src/core/expeditions.js'
import {choicesFor,pranks,tuneIn,socialBeat,dailyAnswer,briefRemark} from '../src/core/conversation.js'
import {socialPose} from '../src/render/social-pose.js'
import {flawOf,flawIds} from '../src/core/temperament.js'
import {affinity,opinion,disposition,adjust} from '../src/core/relationships.js'
import {moveZone,gate} from '../src/core/grounds.js'
import {chat,voiceMode,quickExchange} from '../src/core/recollections.js'
import {loadLanguage,msg} from '../src/languages.js'

function game(seed=7){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  const [a,b,c,d]=w.all
  return {w,s,a,b,c,d}
}
const book=(s,a,b)=>choicesFor(s,a,b,{room:true})
const row=(s,a,b,key)=>book(s,a,b).find(x=>x.key===key)
const snap=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))

test('a nearby question needs no trip to the armchair, and does not change the actual seat or testimony',()=>{
  const {s,w,a,b}=game()
  Object.assign(a,{x:b.x+101,y:b.y+38})
  const before=[a.x,a.y,b.seat,b.x,b.y,b.memory.snapshot()]
  let answer
  w.approach(b.id,()=>{answer=dailyAnswer(s,a,b)},assert.fail,true)
  assert.equal(answer.activity,'clean')
  assert.equal(a.walking,false)
  assert.deepEqual([a.x,a.y,b.seat,b.x,b.y,b.memory.snapshot()],before)
  w.tick(.7)
  assert.equal(dailyAnswer(s,a,b).activity,'clean')
  b.serving='table'
  let cancelled
  w.approach(b.id,assert.fail,reason=>{cancelled=reason},true)
  assert.equal(cancelled,'busy')
  assert.equal(dailyAnswer(s,a,b),undefined)
})

test('a day answer uses only current personal events, never a rumour, a scheduled errand or a private resident',()=>{
  const {s,a,c}=game()
  Object.assign(c,{x:a.x+68,y:a.y,task:'idle',dailyLabel:'明天的任务'})
  const event={day:s.day,minute:Math.floor(s.minute),about:c.id,kind:'self',text:'我吃了早饭。'}
  s.life.memories[c.id]=[{...event,text:'明天',minute:s.minute+2},
    {...event,kind:'heard',text:'别人的话'},{...event,day:s.day-1,text:'昨天'},event]
  assert.equal(dailyAnswer(s,a,c).recall,event.text)
  s.life.memories[c.id].pop()
  assert.equal(dailyAnswer(s,a,c).recall,undefined)
  c.private=true
  assert.equal(dailyAnswer(s,a,c),undefined)
  c.private=false;c.x=a.x+950
  assert.equal(dailyAnswer(s,a,c),undefined)
})

test('a short call reaches the armchair but cannot turn private, scripted or physical topics into shouts',()=>{
  const {s,w,a,b}=game()
  const before=[a.x,a.y,b.x,b.y,b.seat,b.task,b.memory.snapshot()]
  assert.equal(voiceMode(s,a,b),'call')
  assert.equal(dailyAnswer(s,a,b).activity,'clean')
  for(const key of ['news','weather','food','warmth','shutDoor'])assert.ok(briefRemark(row(s,a,b,key)),key)
  for(const key of ['pledge','idle','people','roadNews','wave','checkIn','raise.protect']){
    const choice=row(s,a,b,key)
    assert.equal(briefRemark(choice),false,key)
    assert.equal(socialBeat(s,a,b,choice),undefined)
  }
  assert.equal(briefRemark({id:'ask-food',topic:'food'}),false)
  assert.equal(socialBeat(s,a,b,row(s,a,b,'shutDoor')),'shutDoor')
  assert.equal(chat(s,a,b,'悄悄话'),false)
  assert.equal(quickExchange(s,a,b,'带上门','记着呢'),'call')
  const received=s.life.memories[a.id].filter(m=>m.dialogue)
  assert.deepEqual(received.map(m=>m.dialogue),[{question:'带上门',answer:'记着呢'}])
  assert.deepEqual([a.x,a.y,b.x,b.y,b.seat,b.task,b.memory.snapshot()],before)
  assert.equal(w.player.person.walking,false)
})

test('both people have to hear a call, and quiet hours, private rooms and a noisy kitchen affect the choice',()=>{
  const {s,a,b}=game()
  Object.assign(a,{x:b.x+555,y:b.y})
  assert.equal(voiceMode(s,a,b),'call')
  const original=s.life.memories
  const before=structuredClone(original)
  for(const p of [a,b]){
    const hearing=p.nature.hearing
    p.nature.hearing=5
    assert.equal(quickExchange(s,a,b,'问','答'),undefined)
    p.nature.hearing=hearing
  }
  assert.deepEqual(original,before)
  a.task='dishes'
  assert.equal(voiceMode(s,a,b),undefined)
  a.task='idle'
  b.private=true
  assert.equal(voiceMode(s,a,b),undefined)
  b.private=false
  b.zone='yard'
  assert.equal(voiceMode(s,a,b),undefined)
  b.zone='hall'
  s.minute=23*60
  assert.equal(voiceMode(s,a,b),undefined)
  a.x=b.x+160
  assert.equal(voiceMode(s,a,b),'near')
  s.minute=9*60
  a.x=b.x+555
  b.walking=true
  assert.equal(dailyAnswer(s,a,b).activity,'walk')
  b.walking=false;b.task='idle'
  s.life.memories[b.id]=[{kind:'self',day:s.day,minute:s.minute,about:b.id,text:'悄悄话'}]
  assert.equal(dailyAnswer(s,a,b).recall,undefined)
  a.x=b.x+120
  assert.equal(dailyAnswer(s,a,b).recall,'悄悄话')
})

test('a single warning can carry to the kitchen without a detour or a fabricated reply',()=>{
  const {s,w,b,c}=game()
  c.nature.hearing=90
  b.nature.hearing=5
  assert.equal(voiceMode(s,b,c),undefined)
  const initial=[b.x,b.y,b.seat,b.task]
  advanceLife(s,w,.05)
  assert.equal(s.life.warned,true)
  assert.deepEqual([b.x,b.y,b.seat,b.task],initial)
  advanceLife(s,w,.05)
  assert.equal(b.dailyTarget,'check')
  assert.equal(s.life.cues.filter(e=>e.type==='call').length,1)
  assert.equal(s.life.memories[c.id].filter(m=>m.kind==='received').length,1)
  assert.equal(s.life.memories[b.id].some(m=>m.kind==='received'),false)
})

test('a quiet question that needs a walk leaves an occupied listener on task',()=>{
  const {s,w,a,b}=game()
  s.minute=23*60
  w.people.dad.person.daily=true
  let answer
  w.approach(b.id,()=>{answer=dailyAnswer(s,a,b)},assert.fail,true)
  assert.ok(a.walking)
  for(let t=0;!answer&&t<360;t++)w.tick(.05)
  assert.equal(answer.activity,'clean')
  assert.equal(b.focus,null)
  assert.equal(b.seat,'fireside')
})

test('authored flaws persist and generated flaws use the role and independent seed',()=>{
  const pool=new Set()
  for(let i=0;i<36;i++){
    const {a,b,c,d,s}=game(i)
    assert.deepEqual([a,b,c,d].map(p=>s.people[p.id].flaw),['check','protect','fuss','proud'])
    for(const p of [a,b,c,d]){
      assert.equal(flawOf(i,p.id,p.profile,p.nature,'check'),s.people[p.id].flaw)
      const key=flawOf(i,p.id,{},p.nature)
      assert.equal(flawOf(i,p.id,{},p.nature),key)
      assert.equal(flawOf(i+1,p.id,{},p.nature,key),key)
      pool.add(key)
    }
    assert.deepEqual(d.traits,[])
  }
  assert.deepEqual(pool,new Set(flawIds))
})
test('action picker follows the listener, reuses unlocked scares and only acts on contact',()=>{
  const {s,w,a,b}=game()
  const menu=()=>choicesFor(s,a,b,{room:true,actions:true})
  const before=snap(s,w)
  assert.ok(!menu().some(row=>row.tags.includes('scare')))
  const hello=menu().find(row=>row.key==='wave')
  assert.deepEqual(hello.tags,['greet'])
  assert.equal(socialBeat(s,a,b,hello),undefined)
  assert.deepEqual(snap(s,w),before)
  tuneIn(s,a,'radio')
  const scare=()=>menu().filter(row=>row.tags.includes('scare')).map(row=>row.key)
  assert.deepEqual(scare(),['boo','clap','feint','knock'])
  tuneIn(s,a,'tv')
  assert.deepEqual(scare(),pranks(s,a))
  assert.equal(new Set(menu().map(row=>row.id)).size,menu().length)
  moveZone(w.player,'hall',[b.x+60,b.y],0)
  for(const row of menu().filter(row=>row.id.startsWith('social-')&&!row.tags.includes('scare'))){
    assert.equal(socialBeat(s,a,b,row),row.key)
    assert.equal(a.beat.kind,row.key)
    assert.ok(socialPose({...a,elapsed:a.elapsed+.52,walking:false}))
    assert.ok(socialPose({...b,elapsed:b.elapsed+.9,walking:false}))
  }
  assert.equal(b.lastScare,undefined)
  b.private=true
  assert.equal(socialBeat(s,a,b,hello),undefined)
})

test('browsing has no effect, and only contact resolves a tension once',()=>{
  const {s,w,a,b}=game()
  const before=snap(s,w)
  const start=row(s,a,b,'raise.protect')
  assert.equal(socialBeat(s,a,b,start),undefined)
  assert.deepEqual(snap(s,w),before)
  moveZone(w.player,'hall',[b.x+60,b.y],0)
  const other=structuredClone(opinion(s,a,b)),mood=s.people.dad.mood
  assert.equal(socialBeat(s,a,b,start),'raise.protect')
  const press=row(s,a,b,'press.protect')
  assert.ok(row(s,a,b,'share.protect'))
  const interest=disposition(s,b,a)
  assert.equal(socialBeat(s,a,b,press),'press.protect')
  assert.equal(socialBeat(s,a,b,press),undefined)
  assert.equal(affinity(s,a,b),58)
  assert.deepEqual(opinion(s,a,b),other)
  assert.equal(opinion(s,b,a).resentment,7)
  assert.ok(s.people.dad.mood<mood&&disposition(s,b,a)<interest)
  assert.ok(s.life.changes.some(x=>x.reason==='regret'))
  const saved=snap(s,w),restored=restoreWorld(saved)
  assert.deepEqual(saved.estate.life.changes,s.life.changes)
  assert.deepEqual(opinion(saved.estate,restored.people.dad.person,restored.player.person),opinion(s,b,a))
  assert.equal(row(saved.estate,restored.player.person,restored.people.dad.person,'press.protect'),undefined)
})
test('media, age, gate, alertness, recovery and repeated pranks',()=>{
  const {s,w,a,b,d}=game()
  assert.deepEqual(pranks(s,a),[])
  const adult=a.nature.age
  a.nature.age=11
  assert.ok(pranks(s,a).includes('clap'))
  a.nature.age=adult
  assert.equal(tuneIn(s,a,'tv'),true)
  assert.equal(tuneIn(s,a,'tv'),false)
  assert.ok(pranks(s,a).includes('shadow')&&!pranks(s,a).includes('knock'))
  tuneIn(s,a,'radio')
  assert.ok(pranks(s,a).includes('knock'))
  assert.deepEqual(pranks(s,b),[])
  assert.equal(chat(s,a,d,'hello'),false)
  moveZone(w.player,'yard',gate,0)
  assert.equal(chat(s,a,d,'hello'),true)
  assert.equal(chat(s,d,a,'hello',true),true)
  const boo=row(s,a,d,'boo')
  assert.ok(['alert','boo'].includes(socialBeat(s,a,d,boo)))
  d.elapsed+=.6
  assert.ok(socialPose(d).lean<0)
  d.elapsed+=1.6
  assert.equal(socialPose(d),null)
  assert.equal(socialBeat(s,a,d,boo),'again')
  assert.equal(opinion(s,d,a).resentment,10)
  const saved=snap(s,w)
  assert.deepEqual(pranks(saved.estate,restoreWorld(saved).player.person),pranks(s,a))
})
test('a meal rewards each pair present at the table once, with no reward for a departed diner',()=>{
  const {s,w,a,b,c}=game()
  const meal={ready:500,ate:[],dish:'test'}
  s.minute=510
  for(const p of [a,b,c])moveZone(w.people[p.id],'hall',tablePlace(s,p),0)
  assert.ok(takeMeal(s,w,a,meal))
  assert.ok(takeMeal(s,w,b,meal))
  assert.equal(affinity(s,a,b),61)
  assert.ok(!takeMeal(s,w,b,meal))
  moveZone(w.player,'yard',gate,0)
  assert.ok(takeMeal(s,w,c,meal))
  assert.equal(affinity(s,c,a),60)
  assert.equal(affinity(s,c,b),61)
  assert.equal(s.life.changes.filter(c=>c.reason==='dine').length,2)
  assert.ok(row(s,a,b,'shared.dine'))
  assert.equal(row(s,a,c,'shared.dine'),undefined)
})
test('a completed hunt affects every crew pair, capped, never observers or a cancelled trip',()=>{
  const {s,a,b,c,d}=game()
  decision(s,'admit')
  s.minute=600
  const hunt=(choice,crew=['zhou','dad','gu'])=>travel(s,'lake','hunt',crew,'assist',choice)
  assert.equal(hunt('cancel'),undefined)
  assert.equal(hunt('steady',['dad','dad']),undefined)
  assert.equal(affinity(s,a,b),60)
  adjust(s,d,'tuned',{affinity:84},b)
  const report=hunt('steady')
  assert.equal(report.bonds.length,3)
  assert.equal(affinity(s,a,b),64)
  assert.equal(affinity(s,b,d),100)
  assert.equal(affinity(s,d,a),19)
  assert.equal(affinity(s,a,c),60)
  assert.equal(affinity(s,d,c),15)
  assert.equal(hunt('steady'),undefined)
  assert.equal(affinity(s,a,b),64)
  assert.equal(s.life.changes.filter(e=>e.reason==='hunt').length,3)
  assert.ok(row(s,a,b,'shared.hunt'))
  assert.ok(row(s,b,d,'shared.hunt'))
  assert.equal(row(s,a,c,'shared.hunt'),undefined)
  s.day++
  assert.equal(row(s,a,b,'shared.hunt'),undefined)
})
test('both locales have all social branches, including follow-ups',async()=>{
  for(const locale of ['en-US','zh-CN']){
    await loadLanguage(locale)
    for(const flaw of flawIds)for(const prefix of ['flaw','raise','share','press','answer.raise','answer.share','answer.press']){
      const key='book.'+prefix+'.'+flaw
      assert.notEqual(msg(key),key)
      if(locale==='en-US')assert.doesNotMatch(msg(key),/\p{Script=Han}/u)
    }
  }
})
