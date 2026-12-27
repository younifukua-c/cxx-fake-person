import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inspectionBearing} from '../src/core/inspection-bearing.js'
import {handoffBlock} from '../src/core/inspection-handoff.js'
import {household} from '../src/core/household.js'
import {gate,visitor,yard} from '../src/core/grounds.js'
import {level,stops,walkingArea} from '../src/core/room.js'
import {seats} from '../src/core/furniture.js'
import {depth} from '../src/core/gait.js'
import {feet,walkY} from '../src/core/walk-plane.js'
import {mainPassage} from '../src/core/bedroom-passages.js'
import {hearthPoint} from '../src/core/hearth.js'

const actor=([x,y],heading=0,zone='hall')=>({x,y,heading,zone})
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected)
function fixed(viewer,subject){
  const view=inspectionBearing(viewer,subject)
  assert.equal(view.visible,true)
  assert.equal(view.min,0)
  assert.equal(view.max,0)
  return view
}

test('the iron gate locks the observer, not the visitor’s direction',()=>{
  const player=actor(gate,0,'yard'),guest=actor(visitor,0,'outside')
  const front=Math.atan2((player.y-guest.y)/depth,player.x-guest.x)
  for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI]){
    const view=fixed(player,{...guest,heading:front+turn})
    close(view.yaw,turn)
  }
  assert.equal(inspectionBearing({...player,x:player.x-300},guest).visible,false)
  assert.equal(inspectionBearing(actor(stops.visitor),guest).visible,false)
})

test('the single-night porch is locked and admitted revisits use each real stop',()=>{
  const w=household(0),keeper=w.player.person,guest=w.people.gu.person
  const view=fixed(keeper,guest)
  assert.ok(Math.abs(view.yaw)<.2)
  guest.memory.state.asked.add('sign')
  assert.ok(w.admit())
  function until(check){
    for(let i=0;i<3600&&!check();i++)w.tick(1/90)
    assert.ok(check())
  }
  for(const job of guest.profile.afterAdmission){
    until(()=>!guest.walking&&w.people.gu.location()===job.location)
    let arrived=false
    w.watch(guest.id,()=>{arrived=true})
    until(()=>arrived)
    const next=inspectionBearing(keeper,guest)
    assert.equal(next.visible,true,job.location)
    assert.ok(Number.isFinite(next.yaw))
    const clear=walkingArea(level,keeper).clear([keeper.x,keeper.y],[guest.x,guest.y])
    assert.equal(next.min<0||next.max>0,clear,job.location)
  }
})

test('watching a walker follows the changing bearing without pausing a delivery',()=>{
  for(const carrying of [false,true]){
    const w=household(0),worker=w.people.mom,p=worker.person
    w.player.relocate(level,'hall',[960,740],0)
    worker.relocate(level,'hall',[900,660],0)
    p.serving=carrying?'table':null
    p.holding=carrying
    worker.go([1070,660])
    w.tick(.1)
    const {goal,x,task}=p
    const start=inspectionBearing(w.player.person,p)
    let seen=false
    w.watch(p.id,()=>{seen=true})
    assert.ok(seen)
    w.tick(.35)
    const next=inspectionBearing(w.player.person,p)
    assert.ok(start.visible&&next.visible&&start.yaw!==next.yaw)
    assert.ok(p.x>x&&p.walking&&!p.focus)
    assert.equal(p.goal,goal)
    assert.equal(p.task,task)
    assert.equal(p.holding,carrying)
  }
})

test('the close-up uses projected feet at the worktop, not raw map points',()=>{
  const viewer=actor([762,329]),cook=actor(stops.mother,1.48)
  const view=fixed(viewer,cook)
  const dz=(feet(viewer)-feet(cook))/depth
  close(view.yaw,cook.heading-Math.atan2(dz,viewer.x-cook.x))
  close(view.distance,Math.hypot(dz,viewer.x-cook.x))
  assert.notEqual(feet(cook),cook.y)
})

test('seated occupants can be seen from their assigned approaches',()=>{
  for(const [id,seat] of Object.entries(seats)){
    const subject={...actor(seat.at,seat.face),seatContact:seat,height:210,gait:{seat:1}}
    const viewer=actor(seat.approach)
    assert.equal(inspectionBearing(viewer,subject).visible,true,id)
    fixed(subject,viewer)
  }
})

test('a near-side drag cannot jump a dining chair and resume on the far side',()=>{
  const viewer=actor([818,440]),subject=actor([760,440])
  const area=walkingArea(level,viewer)
  const view=inspectionBearing(viewer,subject)
  assert.ok(view.visible&&view.min < -1.5&&view.max>0&&view.max<.5)
  assert.deepEqual(inspectionBearing(viewer,subject,false),{...view,min:0,max:0})
  const point=t=>[subject.x+view.distance*Math.cos(t),subject.y-view.distance*depth*Math.sin(t)]
  const goal=[subject.x,subject.y]
  for(let step=0;step<=100;step++){
    assert.ok(area.clear(point(view.min+(view.max-view.min)*step/100),goal))
  }
  assert.ok(!area.clear(point(.5),goal))
  assert.ok(area.clear(point(Math.PI),goal))
})

test('bedroom and fireplace walls hide a nearby person, the open passage does not',()=>{
  const floor=([x,y])=>[x,walkY(x,y,'hall')]
  for(const [point,along,from,to,visible] of [
    [mainPassage.point,-104,-160,140,false],
    [mainPassage.point,0,-74,74,true],
    [hearthPoint,245,-40,110,false]
  ]){
    const a=floor(point(along,from)),b=floor(point(along,to))
    assert.ok(level.walkable(a)&&level.walkable(b))
    assert.equal(inspectionBearing(actor(a),actor(b)).visible,visible)
    assert.equal(inspectionBearing(actor(b),actor(a)).visible,visible)
  }
})

test('open ground allows a full arc without changing either actor or their memory',()=>{
  for(const [zone,x,y] of [['hall',990,687],['yard',1000,500]]){
    const viewer=Object.freeze(actor([x+62,y],0,zone))
    const memory=Object.freeze({state:Object.freeze({admitted:true})})
    const subject=Object.freeze({...actor([x,y],0,zone),memory})
    assert.ok((zone==='hall'?level:yard).clear([x+62,y],[x,y]))
    const view=inspectionBearing(viewer,subject)
    assert.deepEqual(view,{yaw:0,min:-Math.PI,max:Math.PI,visible:true,distance:62})
    assert.deepEqual(inspectionBearing(viewer,subject),view)
    close(inspectionBearing(viewer,{...subject,heading:-1.37}).yaw,-1.37)
    assert.equal(subject.memory,memory)
  }
})

test('第一人称看着客厅走过的家人，脚下绕椅不会丢失视线或放宽递物距离',()=>{
  const player=actor([845.52,680.71])
  const subject=actor([833.54,558.89])
  assert.equal(level.clear([player.x,player.y],[subject.x,subject.y]),false)
  const sight=inspectionBearing(player,subject,false)
  assert.ok(sight.visible&&sight.distance>250)
  assert.equal(handoffBlock(player,subject,sight),'reach')
  for(const patch of [{private:true},{visibility:0},{x:170,y:390},{zone:'yard'}]){
    assert.equal(inspectionBearing(player,{...subject,...patch},false).visible,false)
  }
})

test('losing contact, leaving the room or entering privacy stops observation',()=>{
  const viewer=actor([990,687]),subject=actor([1040,687])
  for(const change of [{visibility:.41},{absent:true},{private:true},{zone:'yard'},{x:2400}]){
    assert.equal(inspectionBearing(viewer,{...subject,...change}).visible,false)
  }
  assert.equal(inspectionBearing(viewer,viewer).visible,false)
  assert.equal(inspectionBearing(viewer,null).visible,false)
})
