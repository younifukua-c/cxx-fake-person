import assert from 'node:assert/strict'
import test from 'node:test'
import {estate,advance} from '../src/core/estate.js'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld,syncPeople} from '../src/core/checkpoint.js'
import {loadLanguage,msg} from '../src/languages.js'

test('看向父亲时他偶尔回头，走动、短时遮挡和读档不会重复追问或拦下他的工作',async t=>{
  globalThis.document={addEventListener(){}}
  t.after(async()=>{delete globalThis.document;await loadLanguage('zh-CN')})
  const {visitorDialogue}=await import('../src/ui/visitor-dialogue.js')
  const replies=[]
  for(const locale of ['zh-CN','en-US']){
    await loadLanguage(locale)
    const world=newHousehold(2),s=estate(world)
    initLife(s,world)
    syncPeople(s,world)
    moveZone(world.player,'hall',[1330,710],Math.PI)
    const father=world.people.dad.person
    const lines=[],jobs=new Set()
    const panels={lineFree:true,speak:(text,name,{person})=>lines.push([text,person.id])}
    const observe=(w,run)=>visitorDialogue(w,run,{view:'close',subject:'dad',person:w.people.dad.person},panels,{})
    const view=observe(world,s)
    for(let i=0;i<150;i++)view.wait(.1,false)
    assert.equal(lines.length,0)
    let copy,looked=false
    for(let i=0;i<620;i++){
      advance(s,.15)
      advanceLife(s,world,.1)
      world.tick(.1)
      view.wait(.1,true)
      if(father.gaze!=null)looked=true
      assert.ok(!father.focus)
      if(!father.walking)jobs.add(father.task)
      if(!copy&&lines.length)copy=JSON.parse(JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{})))
    }
    assert.deepEqual(lines,[[msg('observer.brief'),'dad']])
    assert.ok(looked&&father.gaze==null)
    assert.ok(jobs.has('clean')&&jobs.has('warm'),[...jobs].join())
    assert.equal(father.memory.history.length,0)
    assert.ok(copy.estate.life.plan.noticedObserver.dad)
    const again=observe(restoreWorld(copy),copy.estate)
    for(let i=0;i<240;i++)again.wait(.1,true)
    assert.equal(lines.length,1)
    replies.push(lines[0][0])
  }
  assert.notEqual(...replies)
})

test('同一视线内点观察不会自动走近父亲，也不会取消正在走的路',async t=>{
  globalThis.document={addEventListener(){},body:{dataset:{}},
    querySelector:()=>({classList:{toggle(){}},style:{setProperty(){}}})}
  t.after(()=>{delete globalThis.document})
  const {visitSession}=await import('../src/ui/visit-session.js')
  for(const walking of [false,true]){
    const world=newHousehold(3),s=estate(world)
    initLife(s,world)
    const keeper=world.player,hero=keeper.person,dad=world.people.dad.person
    moveZone(keeper,'hall',[1020,674],0)
    moveZone(world.people.dad,'hall',[1320,674],0)
    if(walking)keeper.go([1090,685])
    assert.equal(!!hero.walking,walking)
    const previous=hero.goal
    let looked
    const visit=visitSession(world,s,{
      room:{frame:()=>({hall:{x:0,y:0,scale:1}})},panels:{hidePanel(){},clearLine(){}},
      props:{cancel(){},box:{}},orbit:{begin:p=>{looked=p},transitionsEnabled:()=>false}
    })
    visit.select('dad')
    visit.command('watch',{command:()=>false})
    assert.equal(looked?.id,dad.id)
    assert.equal(hero.goal,previous)
    assert.equal(!!hero.walking,walking)
    assert.ok(!dad.focus)
  }
})
