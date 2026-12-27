import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {exertion,recoverAt,walkAt} from '../src/core/exertion.js'
import {moveZone} from '../src/core/grounds.js'
import {manualWalk} from '../src/core/manual-walk.js'
import {routePace} from '../src/core/route-pace.js'
import {walkingKeys} from '../src/ui/walking-keys.js'

function yard(){
  const world=newHousehold(0),run=estate(world)
  initLife(run,world)
  const actor=world.player,p=actor.person
  moveZone(actor,'yard',[5500,780],0)
  const pace=routePace(run,p)
  const scene={world,run,props:{cancel(){}},panels:{},visit:{focus:{view:'room'},showActions(){}},
    life:{pace,free:()=>true,gardening:()=>false,work:{current:()=>null},menu:{showing:()=>false}}}
  function tick(){
    actor.tick(1/60)
    exertion(run,world,p,1/60)
  }
  return {scene,actor,p,pace,tick,stats:run.people[p.id]}
}

test('单击走、双击同一地点慢跑，按住 Shift 临时快跑，松开还原，拖动只平移',async t=>{
  const events={},listen=(type,fn)=>{events[type]=fn}
  globalThis.document={hidden:false,querySelector:()=>null,addEventListener:listen}
  globalThis.window={addEventListener:listen}
  t.after(()=>{delete globalThis.document;delete globalThis.window})
  const {bindInput}=await import('../src/ui/input.js')
  const {scene,actor,p,pace,tick}=yard()
  const stage={style:{},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:1600,height:900})}
  let commands=0,pans=0
  const lens={pan(){pans++}}
  bindInput(stage,{active:()=>lens,walking:()=>scene,paused:()=>false,hover(){},identify(){},moveCamera(){},
    point(){commands++;actor.go([6150,780]);return pace.jog}})
  function click(timeStamp,shiftKey=false,drag=false){
    const e={clientX:150,clientY:160,button:0,timeStamp,shiftKey}
    events.pointerdown(e)
    stage.onpointerdown(e)
    if(drag)stage.onpointermove({...e,clientX:200})
    stage.onpointerup(e)
  }
  const shift={code:'ShiftLeft',shiftKey:true,target:{}}
  const release=()=>events.keyup({...shift,shiftKey:false})
  click(100)
  tick()
  assert.ok(p.walking&&!p.running)
  click(300)
  assert.equal(commands,1)
  assert.ok(p.running&&!p.sprinting)
  events.keydown(shift)
  assert.ok(p.running&&p.sprinting)
  release()
  assert.ok(p.running&&!p.sprinting)
  click(900,true)
  assert.ok(p.running&&p.sprinting)
  release()
  assert.ok(p.walking&&!p.running&&!p.sprinting)
  events.keydown(shift)
  assert.ok(p.sprinting)
  events.blur()
  assert.ok(!p.sprinting&&!p.running)
  click(1200,true,true)
  assert.equal(pans,1)
  assert.equal(commands,2)
})

test('同向连按才转慢跑，方向键和 Shift 不占用攀爬操作',()=>{
  const {scene,p}=yard()
  const keys=walkingKeys(()=>scene,()=>false)
  const press=(code,timeStamp,shiftKey=false)=>{
    keys.down({code,timeStamp,shiftKey})
    keys.step()
  }
  press('KeyD',100)
  keys.up({code:'KeyD'})
  press('KeyD',600)
  assert.ok(p.walking&&!p.running)
  keys.up({code:'KeyD'})
  press('KeyD',800)
  assert.ok(p.running&&!p.sprinting)
  press('ShiftRight',900,true)
  assert.ok(p.running&&p.sprinting)
  keys.up({code:'ShiftRight'})
  keys.step()
  assert.ok(p.running&&!p.sprinting)
  keys.up({code:'KeyD'})
  assert.ok(!p.walking&&!p.running&&!p.sprinting)
  press('ArrowLeft',950)
  assert.ok(!p.running)
  keys.up({code:'ArrowLeft'})
  const treeClimb={}
  p.active={treeClimb}
  press('ArrowUp',1050,true)
  press('ArrowLeft',1070,true)
  assert.deepEqual(treeClimb,{up:1,side:-1})
  assert.ok(!p.running&&!p.walking)
  keys.clear()
  assert.deepEqual(treeClimb,{up:0,side:0})
})

test('同一路线脚步随速度加快，慢跑沿用原速，疲惫后继续长按不会反复抢跑',()=>{
  function measure(shift,jog){
    const {scene,p,tick,stats}=yard()
    const keys=manualWalk(scene.world,scene.run)
    function stride(){keys.steer(1,0,shift,jog);tick()}
    for(let i=0;i<90;i++)stride()
    // The motor samples a new individual pace each time it extends a route.
    const speed=p.speed/p.actionStyle.pace
    if(shift){
      assert.ok(p.gait.sprint>.6)
      stats.energy=walkAt(p,stats)
      stride()
      for(let i=0;i<90;i++){
        stride()
        assert.ok(p.walking&&!p.running&&!p.sprinting)
      }
      assert.ok(stats.energy>walkAt(p,stats))
      keys.steer(1,0,false)
      stride()
      assert.ok(!p.sprinting)
      stats.energy=recoverAt+1
      stride()
      assert.ok(!p.sprinting)
      keys.steer(1,0,false)
      stride()
      assert.ok(p.sprinting)
    }else assert.equal(p.gait.sprint,0)
    return speed
  }
  const walk=measure(false,false),jog=measure(false,true),sprint=measure(true,false)
  assert.ok(Math.abs(jog/walk-1.72)<.02)
  assert.ok(sprint>jog*1.25)
})

test('过门延续原路线步速，改点、抵达和就座时不遗留快跑',()=>{
  const {actor,p,pace,tick}=yard()
  const gate=actor.go([5510,780],()=>{
    actor.go([5800,780])
    pace.crossed(gate)
  })
  pace.jog()
  pace.hold()
  for(let i=0;i<60&&p.goal===gate;i++)tick()
  assert.notEqual(p.goal,gate)
  assert.ok(p.sprinting&&p.running)
  pace.release()
  assert.ok(p.running&&!p.sprinting)
  pace.hold()
  actor.go([5600,780])
  pace.release()
  assert.ok(p.walking&&!p.running&&!p.sprinting)
  p.seatGoal='chair'
  pace.hold()
  pace.jog()
  assert.ok(!p.running)
  p.seatGoal=null
  pace.hold()
  assert.ok(p.sprinting)
  for(let i=0;i<120&&p.walking;i++)tick()
  assert.ok(!p.walking&&!p.running&&!p.sprinting)
})
