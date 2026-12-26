import assert from 'node:assert/strict'
import test from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {makeGait,advanceGait,solveLeg} from '../src/core/gait.js'
import {skeleton} from '../src/core/actor-spec.js'
import {runStep,strideHeight} from '../src/core/run-cycle.js'

function runner(seed=0,speed=329){
  const p=newHousehold(seed).player.person
  Object.assign(p,{zone:'yard',walking:true,running:true,heading:0,target:0,speed})
  p.gait=makeGait(p,p.y)
  return p
}

function tick(p,dt,onStrike){
  p.x+=p.speed*dt
  advanceGait(p,p.y,dt,p.walking?5000:0,onStrike)
}

test('heel peaks behind the hip and clears the ground before the next landing',()=>{
  const release=runStep(1,{lift:0,tilt:0})
  const from={lift:release.heel,tilt:release.roll}
  const keys=Array.from({length:101},(_,i)=>runStep(i/100,from))
  assert.equal(keys[0].lift,from.lift)
  assert.equal(keys[0].tilt,from.tilt)
  assert.equal(keys[0].hip,release.hip)
  assert.equal(release.lift,0)
  assert.equal(release.tilt,0)
  for(const [i,k] of keys.entries()){
    assert.ok(k.lift>=0&&k.heel>=0)
    if(i>0)assert.ok(k.pass>=keys[i-1].pass&&k.pull>=keys[i-1].pull)
    if(i<=40)assert.equal(k.pull,0)
    if(i>=70)assert.ok(k.lift<45&&k.tilt<.25)
  }
})

test('steady jog uses alternating contacts with low forward swing across seeds and frame rates',()=>{
  for(const [seed,speed,fps] of [[0,329,120],[3,310,90],[21,343,144]]){
    const p=runner(seed,speed),g=p.gait
    const strikes=[],sides=new Set()
    let peak=0,highest=0,behind=0
    for(let i=0;i<fps*4;i++){
      const planted=g.legs.map(l=>l.lift?null:[l.x,l.y])
      tick(p,1/fps,()=>strikes.push(i/fps))
      if(i<fps)continue
      const yaw=-.182*(g.travel+.24*(g.travel-g.cross))
      const shift=g.style.sway*g.weight*.45
      for(const [j,foot] of g.legs.entries()){
        if(planted[j]&&!foot.lift){
          assert.deepEqual([foot.x,foot.y],planted[j])
          sides.add(j)
        }
        const hipX=skeleton.hipHalfWidth*foot.sign+shift
        const pose=solveLeg(foot,hipX,strideHeight(g),yaw)
        peak=Math.max(peak,-pose.thigh*180/Math.PI)
        if(foot.lift>highest){highest=foot.lift;behind=foot.forward}
        if(foot.forward>=0)assert.ok(foot.lift<65)
      }
    }
    assert.equal(sides.size,2)
    assert.ok(peak>20&&peak<40,'thigh '+peak)
    assert.ok(highest>100&&highest<155&&behind< -140)
    assert.ok(strikes.length>=8)
    for(let i=3;i<strikes.length;i++){
      const elapsed=strikes[i]-strikes[i-1]
      assert.ok(elapsed>.30&&elapsed<.44,'step interval '+elapsed)
    }
  }
})

test('cancel during recovery, passing and landing starts at the live ankle and cannot kick it back',()=>{
  for(const phase of [.09,.24,.45,.67,.8,.92]){
    const p=runner(),g=p.gait
    for(let i=0;i<240;i++)tick(p,1/120)
    for(let i=0;i<60&&Math.abs((g.moving?.phase??1)-phase)>.013;i++)tick(p,1/120)
    assert.ok(Math.abs(g.moving.phase-phase)<.014)
    const foot=g.legs[g.moving.i]
    const {x,lift}=foot
    p.running=p.walking=false
    p.speed=0
    tick(p,1/120)
    assert.ok(Math.abs(foot.x-x)/g.scale<8,'ankle snapped at '+phase)
    assert.ok(foot.lift<=lift)
    for(let i=0;i<140;i++)tick(p,1/120)
    assert.ok(!g.moving&&g.legs.every(l=>!l.lift&&!l.tilt))
  }
})
