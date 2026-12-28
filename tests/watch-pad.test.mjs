import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'

async function watch(t){
  const world=newHousehold(0),run=estate(world)
  initLife(run,world)
  const actor=world.player,p=actor.person
  moveZone(actor,'yard',[5500,780],0)
  const scene={world,run,props:{cancel(){}},panels:{},visit:{focus:{view:'close'},showActions(){}},
    life:{free:()=>true,gardening:()=>false,work:{current:()=>null},menu:{showing:()=>false}},
    angle:Math.PI,watchAngle:0}
  const events={},actions=[],listen=(type,fn)=>{events[type]=fn}
  const guide={hidden:true,append(el){this.pad=el}}
  const capture=new Set()
  const grip={setAttribute(){},removeAttribute(){}}
  const pad={contains:el=>el===pad,setAttribute(){},querySelector:()=>grip,
    getBoundingClientRect:()=>({left:100,top:200,width:100,height:100}),
    setPointerCapture:id=>capture.add(id),hasPointerCapture:id=>capture.has(id),
    releasePointerCapture:id=>capture.delete(id)}
  globalThis.document={hidden:false,body:{dataset:{}},documentElement:{lang:'zh-CN'},addEventListener:listen,
    getElementById:id=>id==='inspectionBearing'?guide:null,createElement:()=>pad,querySelector:()=>null}
  globalThis.window={addEventListener:listen}
  t.after(()=>{delete globalThis.document;delete globalThis.window})
  const {bindInput}=await import('../src/ui/input.js')
  const stage={style:{},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:800,height:480})}
  const lens={rotate(){actions.push('rotate')}}
  const keys=bindInput(stage,{walking:()=>scene,active:()=>lens,moveCamera(){},hover:()=>'',paused:()=>false,
    act:id=>actions.push(id)})
  function tick(n=1){
    for(let i=0;i<n;i++){keys.step();actor.tick(1/60)}
  }
  function pointer(type,x=0,y=0,pointerId=1,target=pad){
    const e={pointerId,target,button:0,clientX:x+150,clientY:y+250,preventDefault(){}}
    if(type==='pointerdown')events.pointerdown(e)
    target['on'+type](e)
  }
  function key(code,down=true,timeStamp=0){
    events[down?'keydown':'keyup']({target:{},code,timeStamp,preventDefault(){}})
  }
  tick()
  assert.ok(pad.hidden)
  guide.hidden=false
  tick()
  assert.equal(pad.hidden,false)
  return {tick,p,guide,pad,capture,key,pointer,stage,scene,events,actions}
}

test('观察中的 WASD 和方向盘跟小图方向，方向键与拖动仍可转镜头',async t=>{
  const {tick,p,key,pointer,stage,scene,actions}=await watch(t)
  key('KeyD')
  tick(14)
  assert.ok(p.walking&&p.x>5500)
  key('ArrowRight')
  pointer('pointerdown',0,0,2,stage)
  pointer('pointermove',34,0,2,stage)
  tick()
  assert.ok(p.walking)
  pointer('pointerup',34,0,2,stage)
  assert.deepEqual(actions,['right','rotate'])
  key('KeyD',false)
  assert.ok(!p.walking)
  scene.visit.focus.view='patrol'
  scene.watchAngle=Math.PI/2
  const before=p.x
  pointer('pointerdown',0,-40)
  tick(36)
  assert.ok(p.walking&&p.x<before)
  pointer('pointermove',0,0)
  assert.ok(!p.walking)
  pointer('pointermove',0,68)
  tick(45)
  assert.ok(p.walking&&p.x>before)
  pointer('pointerup')
  assert.ok(!p.walking)
})

test('按住方向盘同时松键、另一个触点、拖回中心与捕获丢失不会抢方向或续步',async t=>{
  const {tick,p,key,pointer,capture}=await watch(t)
  key('KeyW')
  pointer('pointerdown',40,0)
  pointer('pointerdown',-40,0,2)
  key('KeyW',false)
  pointer('pointerup',0,0,2)
  tick(12)
  assert.ok(p.walking&&p.x>5500&&capture.has(1)&&!capture.has(2))
  key('KeyA')
  pointer('pointerup')
  const at=p.x
  tick()
  assert.ok(p.walking&&p.goal[0]<at)
  tick(60)
  assert.ok(p.walking&&p.x<at)
  key('KeyA',false)
  for(const event of ['pointercancel','lostpointercapture']){
    pointer('pointerdown',-38,12)
    tick()
    assert.ok(p.walking)
    pointer(event)
    pointer('pointermove',34,12)
    tick()
    assert.ok(!p.walking&&!capture.size)
  }
})

test('弹窗、收回视线、暂离窗口或交接物品会即时中断，恢复后不继续走',async t=>{
  const {tick,p,key,pointer,pad,guide,scene,capture,events}=await watch(t)
  for(const block of ['panel','room','blur','transfer','disable']){
    pointer('pointerdown',37,-19)
    tick()
    assert.ok(p.walking&&capture.has(1))
    if(block==='panel')scene.panels.occupied=true
    if(block==='room'){guide.hidden=true;scene.visit.focus.view='room'}
    if(block==='blur')events.blur()
    if(block==='transfer')p.transfer=true
    if(block==='disable')scene.watchAngle=undefined
    tick()
    assert.ok(!p.walking&&!capture.size&&pad.hidden,block)
    scene.panels.occupied=false
    guide.hidden=false
    scene.visit.focus.view='close'
    events.focus()
    p.transfer=false
    scene.watchAngle=0
    tick()
    assert.ok(!p.walking&&!pad.hidden)
  }
  key('KeyS')
  tick()
  assert.ok(p.walking)
  scene.visit.focus.view='room'
  tick()
  assert.ok(!p.walking)
})

test('方向盘按住穿过门廊后反向走回，保留观察视角与触点捕获',async t=>{
  const {tick,p,pointer,capture,scene}=await watch(t)
  const passed=[]
  scene.visit.overlay={hud(){passed.push(p.zone)}}
  moveZone(scene.world.player,'hall',[1413,822],Math.PI/2)
  pointer('pointerdown',0,41)
  for(let i=0;p.zone==='hall'&&i<300;i++)tick()
  assert.equal(p.zone,'yard')
  tick(22)
  assert.ok(capture.has(1)&&p.walking)
  pointer('pointermove',0,-41)
  for(let i=0;p.zone==='yard'&&i<300;i++)tick()
  assert.equal(p.zone,'hall')
  assert.equal(scene.visit.focus.view,'close')
  assert.deepEqual(passed,['yard','hall'])
  pointer('pointerup')
  assert.ok(!capture.size&&!p.walking)
})

test('换回日常后同向按键不误判为双击慢跑，不提供移动视角的旧观察仍能用原按键',async t=>{
  const {tick,p,key,scene,pad,actions}=await watch(t)
  key('KeyD')
  tick()
  key('KeyD',false)
  scene.visit.focus.view='room'
  key('KeyD',true,120)
  tick()
  assert.ok(p.walking&&!p.running&&pad.hidden)
  key('KeyD',false)
  scene.visit.focus.view='close'
  scene.watchAngle=undefined
  key('KeyW')
  tick()
  assert.deepEqual(actions,['up'])
  assert.ok(!p.walking&&pad.hidden)
})
