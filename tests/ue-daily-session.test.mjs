import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {dailySession} from '../tools/ue-daily-session.mjs'
import {dailyRoute} from '../tools/ue-daily-route.mjs'
import {stops} from '../src/core/room.js'
import {depth} from '../src/core/gait.js'
import {door,onEstate,sites} from '../src/core/grounds.js'
import {cupSize} from '../src/core/drinking.js'
import {waterPerPortion} from '../src/core/provisions.js'

const tick=dt=>({op:'tick',dt})
const cup={op:'cup'},stop={op:'stop'},save={op:'save'},load={op:'load'}
const yard={op:'move',x:1624,y:988,run:true}
const home={op:'move',x:1020,y:674,run:false}
const point=frame=>[frame.x,frame.y]
const contents=frame=>[frame.id,frame.place,frame.holder,frame.ml,frame.water]
const distanceCm=([x,y],[u,v])=>.8*Math.hypot(x-u,(y-v)/depth)

function until(send,condition){
  for(let i=0;i<1200;i++){
    const frame=send(tick(1/30))
    assert.equal(frame.issue,null)
    if(condition(frame))return frame
  }
  assert.fail('The expected session state was never reached')
}

test('JSONL returns one state per input, including malformed commands, without saving on disk',()=>{
  const script=fileURLToPath(new URL('../tools/ue-daily-session.mjs',import.meta.url))
  const input=['{','null',load,tick(0),{op:'move',x:null,y:3},tick(-1),cup,tick(16),stop]
    .map(c=>typeof c==='string'?c:JSON.stringify(c)).join('\r\n')
  const run=spawnSync(process.execPath,[script],{input,encoding:'utf8',timeout:15000})
  assert.equal(run.status,0,run.stderr)
  const frames=run.stdout.trim().split('\n').map(line=>JSON.parse(line))
  assert.deepEqual(frames.map(f=>f.issue),['command','command','no-save',null,'point','dt',null,null,null])
  assert.ok(frames.every(f=>f.actor==='dad'&&f.id==='cup1'))
  assert.equal(frames[6].phase,'walk')
  assert.deepEqual(contents(frames[7]),['cup1','table',null,0,100])
})

test('projected movement walks through the door, saves yard coordinates and returns through the same door',()=>{
  const send=dailySession()
  assert.ok(send(yard).running)
  let last=send(tick(0))
  const end=until(send,frame=>{
    assert.ok(Math.hypot(frame.x-last.x,frame.y-last.y)<13,'door transition jumped')
    if(frame.phase==='walk')assert.ok(frame.time>=0&&frame.time<=1.6)
    last=frame
    return !frame.walking
  })
  assert.equal(end.zone,'yard')
  assert.deepEqual(point(end),point(yard))
  send(save)
  assert.equal(send(home).running,false)
  const arrival=until(send,frame=>!frame.walking)
  assert.equal(arrival.zone,'hall')
  assert.deepEqual(point(arrival),point(home))
  assert.deepEqual(point(send(load)),point(end))
  send(cup)
  const drinking=until(send,f=>f.phase==='drink')
  assert.equal(drinking.zone,'hall')
  assert.deepEqual(point(drinking),stops.map)
})

test('Dusk keeps its baked farm boundary on exit and after a yard checkpoint',()=>{
  const send=dailySession()
  function walk(u,v){
    const [x,y]=onEstate('yard',u,v)
    assert.equal(send({op:'move',x,y}).issue,null)
    const end=until(send,f=>!f.walking)
    assert.equal(end.zone,'yard')
    return point(end)
  }
  const eastCorner=onEstate('yard',1316,392)
  assert.deepEqual(walk(1350,267),eastCorner) // inside the original pen
  const barn=onEstate('yard',955,284)
  assert.deepEqual(walk(955,284),barn)
  send(save)
  send(home)
  until(send,f=>!f.walking)
  assert.deepEqual(point(send(load)),barn)
  assert.deepEqual(walk(1900,147),eastCorner) // beyond the original wall
})

test('after drinking, ordinary clicks reach the porch, well, gate and home through the same doorway',()=>{
  const route=[
    ['hall',[1010,604]],['hall',[1300,715]],['yard',[1470,887]],
    ['yard',onEstate('yard',...sites.well.at)],['yard',onEstate('yard',...sites.gate.at)],
    ['yard',[1940,945]],['yard',point(yard)],['hall',stops.exit],['hall',point(home)]
  ]
  assert.deepEqual(dailyRoute.map(([,zone,xy])=>[zone,xy]),route)
  function walk(dt){
    const send=dailySession()
    assert.equal(send(cup).travelCm,0)
    let frame=until(send,f=>f.phase==='idle'&&f.ml===0)
    const result=contents(frame)
    const crossings=[]
    for(const [zone,[x,y]] of route){
      const start=frame
      frame=send({op:'move',x,y})
      assert.equal(frame.travelCm,start.travelCm)
      assert.equal(frame.phase,'walk')
      for(let t=0;frame.walking&&t<15;t+=dt){
        const last=frame
        frame=send(tick(dt))
        const travel=frame.travelCm-last.travelCm
        assert.ok(travel>=0&&travel<180*dt,'unexpected walking speed')
        assert.ok(travel+1e-6>=distanceCm(point(frame),point(last)),'path shorter than its chord')
        if(frame.zone!==last.zone){
          assert.ok(distanceCm(point(frame),door.hall)<=travel+1e-6)
          crossings.push(frame.zone)
        }
        assert.equal(frame.issue,null)
        assert.equal(frame.actor,'dad')
        assert.deepEqual(contents(frame),result)
      }
      assert.equal(frame.phase,'idle')
      assert.equal(frame.zone,zone)
      assert.deepEqual(point(frame),[x,y])
    }
    assert.deepEqual(crossings,['yard','hall'])
    assert.equal(send(cup).issue,'empty')
    return frame.travelCm
  }
  assert.ok(Math.abs(walk(1/30)-walk(.25))<.1,'long ticks must include the distance around corners')
})

test('travel survives redirects and stops, but a loaded checkpoint starts a fresh motion history',()=>{
  const send=dailySession()
  send(yard)
  const outside=until(send,f=>f.zone==='yard'&&f.walking)
  assert.ok(outside.travelCm>0)
  assert.equal(send(save).travelCm,outside.travelCm)
  assert.equal(send(home).travelCm,outside.travelCm)
  // A reversal at the sill starts with a pivot on the planted foot.
  const pivot=send(tick(.25))
  assert.notEqual(pivot.heading,outside.heading)
  assert.equal(pivot.travelCm,outside.travelCm)
  const moved=until(send,f=>f.zone==='hall'&&f.walking)
  assert.ok(moved.travelCm>outside.travelCm)
  assert.equal(send(stop).travelCm,moved.travelCm)
  assert.equal(send(tick(3)).travelCm,moved.travelCm)
  const restored=send(load)
  assert.deepEqual(point(restored),point(outside))
  assert.equal(restored.travelCm,0)
  assert.equal(send(tick(.25)).travelCm,0)
  send(home)
  const back=until(send,f=>!f.walking)
  assert.deepEqual(point(back),point(home))
  assert.ok(back.travelCm>0)
})

test('the same cup changes ownership and hydration once, at the clip contact markers',()=>{
  const send=dailySession(),initial=send(tick(0))
  assert.deepEqual(initial.stand,stops.map)
  assert.equal(initial.ml,cupSize)
  assert.equal(send(cup).phase,'walk')
  const water=Math.min(100,initial.water+waterPerPortion)
  let last=0
  const frames=new Set()
  until(send,f=>{
    if(f.phase!=='drink')return last>7.4
    assert.deepEqual(point(f),stops.map)
    assert.ok(!f.walking&&f.time>=2.4&&f.time<=8.2&&f.time>=last)
    const held=f.time>=3&&f.time<7.4,swallowed=f.time>=5.5
    assert.deepEqual(contents(f),[initial.id,held?'hand':'table',held?'dad':null,
      swallowed?0:cupSize,swallowed?water:initial.water])
    frames.add([held,swallowed].join())
    last=f.time
    return false
  })
  assert.equal(frames.size,4)
  assert.equal(send(cup).issue,'empty')
  assert.deepEqual(contents(send(tick(8))),[initial.id,'table',null,0,water])
})

test('redirecting a walk cancels the pending pickup, and a stop cancels the next route',()=>{
  const send=dailySession(),first=send(cup)
  assert.equal(send(cup).issue,'busy')
  send(tick(.8))
  send(yard)
  const here=send(stop)
  assert.equal(here.phase,'idle')
  const after=send(tick(16))
  assert.deepEqual(point(after),point(here))
  assert.deepEqual(contents(after),contents(first))
})

for(const marker of [2.6,3.3,4.4,5.65,6.9,7.65]){
  test('interrupt and restore near clip '+marker+'s without replaying callbacks',()=>{
    const send=dailySession()
    send(cup)
    const reached=until(send,f=>f.phase==='drink'&&f.time>=marker)
    assert.equal(send(cup).issue,'busy')
    send(save)
    assert.equal(send(home).phase,'walk')
    const left=send(tick(12))
    assert.deepEqual(contents(left),contents(reached))
    assert.deepEqual(point(left),point(home))
    for(let i=0;i<2;i++){
      const restored=send(load)
      assert.equal(restored.phase,'idle')
      assert.deepEqual(contents(send(tick(2))),contents(reached))
      const resume=send(cup)
      assert.equal(resume.issue,marker<7.4?null:'empty')
      assert.deepEqual(contents(send(tick(10))),['cup1','table',null,0,100])
    }
    assert.equal(dailySession()(load).issue,'no-save')
  })
}
