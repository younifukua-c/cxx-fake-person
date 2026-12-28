import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {exertion,walkAt} from '../src/core/exertion.js'
import {areas,door,moveZone,yard} from '../src/core/grounds.js'
import {depth} from '../src/core/gait.js'
import {manualWalk} from '../src/core/manual-walk.js'
import {estateTrees} from '../src/core/woodland.js'

function game(zone='yard',start=[5500,780],heading=0){
  const world=newHousehold(0),run=estate(world)
  initLife(run,world)
  const actor=world.player,p=actor.person
  moveZone(actor,zone,start,heading)
  const advance=()=>{
    actor.tick(1/60)
    exertion(run,world,p,1/60)
    assert.ok(areas[p.zone].walkable([p.x,p.y]))
  }
  return {world,run,actor,p,advance,stats:run.people[p.id]}
}

test('直走与斜走的地面速度相同，续走不间歇，Shift 透支前回到步行',()=>{
  const distances=[]
  for(const [x,z] of [[1,0],[1,1],[0,1]]){
    const {world,run,p,advance,stats}=game('yard',[5500,780],Math.atan2(z,x))
    const keys=manualWalk(world,run)
    const energy=stats.energy
    for(let i=0;i<180;i++){
      keys.steer(x,z,true)
      advance()
      if(i>60)assert.ok(p.walking&&p.running&&p.sprinting&&p.speed>230)
    }
    distances.push(Math.hypot(p.x-5500,(p.y-780)/depth))
    assert.ok(stats.energy<energy)
    keys.steer(x,z,false)
    assert.ok(!p.running&&p.walking)
    stats.energy=walkAt(p,stats)
    keys.steer(x,z,true)
    assert.ok(!p.running&&p.walking)
    keys.stop()
    assert.ok(!p.walking&&!p.running&&!p.sprinting&&!p.goal)
  }
  assert.ok(Math.max(...distances)-Math.min(...distances)<.01)
})

test('按住向外或向内能穿过门槛，门被占用时等候，侧移不会切换场地',()=>{
  const {world,run,p,advance}=game('hall',[1413,822],Math.PI/2)
  const keys=manualWalk(world,run)
  const guard={zone:'yard',x:door.yard[0],y:door.yard[1]}
  world.all.push(guard)
  const move=(x,z,frames)=>{
    for(let i=0;i<frames;i++){keys.steer(x,z,true);advance()}
  }
  move(0,1,90)
  assert.equal(p.zone,'hall')
  assert.ok(Math.hypot(p.x-door.hall[0],p.y-door.hall[1])<2)
  world.all.pop()
  move(0,1,48)
  assert.equal(p.zone,'yard')
  assert.ok(p.y>door.yard[1]+12)
  move(0,-1,148)
  assert.equal(p.zone,'hall')
  move(1,0,72)
  assert.equal(p.zone,'hall')
})

test('持续按键不会绕到树干、墙或桌椅背后，松键不取消后续鼠标目标',()=>{
  const tree=estateTrees.find(t=>t.elm===0)
  const at=[tree.x-190,tree.y]
  const {world,run,p,actor,advance}=game('yard',at)
  const keys=manualWalk(world,run)
  for(let i=0;i<120;i++){keys.steer(1,0,true);advance()}
  assert.ok(!p.walking&&p.x<=tree.x-tree.clearance+.01&&p.x>at[0])
  assert.ok(yard.clear(at,[p.x,p.y]))
  keys.steer(-1,0,false)
  const next=actor.go([1000,99])
  keys.stop()
  assert.equal(p.goal,next)
  assert.ok(p.walking)
  moveZone(actor,'hall',[1020,674],0)
  const indoor=manualWalk(world,run)
  for(let i=0;i<150;i++){indoor.steer(1,0,false);advance()}
  assert.ok(p.x>1020&&p.x<1175&&!p.walking)
})

test('按键、鼠标、弹窗和失焦切换不会续走或抢走观察操作',async t=>{
  const events={},acted=[]
  const target={matches:()=>false,closest:()=>null}
  const dispatch=(type,code,extra={})=>events[type]({code,shiftKey:false,target,preventDefault(){},...extra})
  const listen=(type,fn)=>{events[type]=fn}
  const env={hidden:false,querySelector:()=>null,addEventListener:listen}
  globalThis.document=env
  globalThis.window={addEventListener:listen}
  t.after(()=>{delete globalThis.document;delete globalThis.window})
  const {bindInput}=await import('../src/ui/input.js')
  const {world,run,p,advance}=game()
  const scene={world,run,visit:{focus:{view:'room'},showActions(){}},props:{cancel(){}},
    life:{free:()=>true,gardening:()=>false,work:{current:()=>null},menu:{showing:()=>false}},panels:{}}
  const input=bindInput({},{walking:()=>scene,paused:()=>false,identify(){},act:id=>acted.push(id)})
  const tick=()=>{input.step();advance()}
  dispatch('keydown','KeyD')
  tick()
  dispatch('keydown','ShiftLeft',{shiftKey:true})
  tick()
  assert.ok(p.walking&&p.running&&p.sprinting)
  dispatch('keyup','ShiftLeft')
  tick()
  assert.ok(p.walking&&!p.running&&!p.sprinting)
  dispatch('keydown','KeyA')
  tick()
  assert.ok(!p.walking)
  dispatch('keyup','KeyA')
  tick()
  assert.ok(p.walking)
  scene.panels.occupied=true
  tick()
  scene.panels.occupied=false
  tick()
  assert.ok(!p.walking)
  for(const event of ['keyup','blur','pointerdown','visibilitychange']){
    dispatch('keydown','KeyD')
    tick()
    assert.ok(p.walking)
    env.hidden=event==='visibilitychange'
    dispatch(event,'KeyD')
    env.hidden=false
    if(event==='blur'||event==='visibilitychange')dispatch('focus')
    tick()
    assert.ok(!p.walking)
  }
  scene.visit.focus.view='close'
  dispatch('keydown','KeyW')
  scene.visit.focus.view='room'
  dispatch('keydown','KeyW',{target:{matches:()=>true}})
  tick()
  assert.ok(!p.walking)
  assert.deepEqual(acted,['pause','up'])
  env.body={dataset:{eyes:'true'}}
  let consumed=0
  const space=repeat=>dispatch('keydown','Space',{repeat,preventDefault:()=>consumed++})
  scene.panels.occupied=true
  space(false)
  assert.ok(!p.jump)
  scene.panels.occupied=false
  dispatch('keydown','KeyW')
  tick()
  space(false)
  assert.ok(p.jump&&p.walking)
  const jump=p.jump
  space(true)
  assert.equal(p.jump,jump)
  dispatch('keyup','KeyW')
  for(let i=0;i<80;i++)tick()
  assert.ok(!p.jump)
  space(true)
  assert.ok(!p.jump)
  assert.equal(consumed,4)
  assert.deepEqual(acted,['pause','up'])
  dispatch('keydown','Pause')
  assert.equal(acted.at(-1),'pause')
})
