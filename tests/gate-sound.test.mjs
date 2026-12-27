import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife,ring} from '../src/core/daily-life.js'
import {listening} from '../src/core/hearing.js'
import {bellPost} from '../src/core/property-line.js'
import {householdMix} from '../src/household-audio.js'
import {mainPassage} from '../src/core/bedroom-passages.js'
import {walkY} from '../src/core/walk-plane.js'

function home(){
  const world=newHousehold(0),s=estate(world)
  initLife(s,world)
  const me=world.player.person,ear=listening(s.life)
  const signals=time=>ear.collect(s,me,world.all,time)
  return {world,s,me,ear,signals}
}

test('首次摇铃只有一个声源，横跨整屋，听不见的位置不补播，墙后不出现喊话文字',()=>{
  const {world,s,me,signals}=home()
  advanceLife(s,world,.05)
  const audible=()=>signals(.2).find(a=>a.type==='bell')
  assert.equal(signals(.2).some(a=>a.type==='call'),false)
  assert.equal(audible().text,undefined)
  me.nature.hearing=0
  const points=[[1020,674],[720,170],[205,340],[-232,345],[1390,385],[1450,130]]
  for(const [x,y] of points){
    Object.assign(me,{x,y,private:x<0})
    const signal=audible()
    assert.ok(signal&&householdMix(signal).gain>.05,'bell at '+[x,y])
    assert.ok(householdMix(signal).cutoff<15500)
  }
  const [x,y]=bellPost
  const levels=[0,100,600,1200].map(dx=>{
    Object.assign(me,{zone:'yard',x:x+dx,y,private:false})
    return householdMix(audible()).gain
  })
  assert.ok(levels.every((v,i)=>v>0&&(!i||v<levels[i-1])))
  me.x=x+9000
  assert.equal(audible(),undefined)
  me.x=x
  ring(s,world)
  assert.equal(signals(6).some(a=>a.type==='bell'),false)
  assert.equal(s.life.cues.filter(a=>a.type==='bell').length,1)
})

test('同一脚印的音量和高频随开门而变，不把镜头作为听者',()=>{
  const {world,s,me,ear,signals}=home()
  const place=(p,d)=>{
    const [x,y]=mainPassage.point(0,d)
    Object.assign(p,{x,y:walkY(x,y,'hall'),zone:'hall'})
    return {x,y}
  }
  const walker=world.people.mom.person,other=world.people.dad.person
  place(me,-150)
  place(other,260)
  const strike=place(walker,150)
  walker.gait={next:1,legs:[{...strike,yaw:0}]}
  ear.footfall(walker)
  const step=t=>signals(t).find(a=>a.foot!=null)
  const shut=step(0)
  place(other,0)
  const open=step(.1)
  assert.equal(open.key,shut.key)
  assert.ok(shut.level<open.level)
  assert.ok(householdMix(shut).gain<householdMix(open).gain)
  assert.ok(householdMix(shut).cutoff<householdMix(open).cutoff)
  assert.deepEqual(s.life.cues,[])
})

test('正篇不自动催促、编入口供或强制中断正在进行的交谈，单夜保持剧情',()=>{
  const {world}=home()
  const memory=world.people.gu.person.memory
  memory.state.started=true
  for(const seconds of [23,29,44,143])assert.equal(memory.wait(seconds,false,true),undefined)
  assert.equal(memory.state.over,false)
  memory.wait(2,true,true)
  assert.equal(memory.state.over,false)
  memory.wait(.1,false,true)
  assert.equal(memory.state.over,true)
  assert.equal(memory.history.length,0)
  const classic=newHousehold(0).people.gu.person.memory
  classic.state.started=true
  assert.equal(classic.wait(23,false).topic,'wait')
})
